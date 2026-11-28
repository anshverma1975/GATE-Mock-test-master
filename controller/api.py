"""REST API for the Quiz Master application.

All endpoints return JSON and (except login/register) require a signed
access token sent as:

    Authorization: Bearer <token>
"""

import uuid
from functools import wraps

from flask import Blueprint, current_app, g, jsonify, request
from flask_security import hash_password, verify_password
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from controller.database import db
from controller.models import (
    Activity,
    Attempt,
    AttemptAnswer,
    Question,
    Quiz,
    Role,
    Subject,
    User,
)

api = Blueprint("api", __name__, url_prefix="/api")

TOKEN_SALT = "quiz-master-access-token"

MIN_PASSWORD_LENGTH = 4


# ---------------------------------------------------------------------------
# Tokens / authentication helpers
# ---------------------------------------------------------------------------
def _serializer():
    return URLSafeTimedSerializer(current_app.secret_key, salt=TOKEN_SALT)


def issue_token(user):
    return _serializer().dumps({"uid": user.id})


def _token_from_request():
    header = request.headers.get("Authorization", "")
    if header.lower().startswith("bearer "):
        return header[7:].strip()
    return None


def _user_from_token():
    token = _token_from_request()
    if not token:
        return None
    try:
        data = _serializer().loads(
            token, max_age=int(current_app.config["TOKEN_MAX_AGE"])
        )
    except (BadSignature, SignatureExpired):
        return None
    return db.session.get(User, data.get("uid"))


def _authenticated():
    user = _user_from_token()
    if user is None:
        return None, (jsonify({"error": "Authentication required. Please log in."}), 401)
    if not user.active:
        return None, (jsonify({"error": "This account has been disabled."}), 403)
    return user, None


def auth_required(view):
    """Attach the authenticated user to ``g.api_user`` or answer 401."""

    @wraps(view)
    def wrapper(*args, **kwargs):
        user, failure = _authenticated()
        if failure:
            return failure
        g.api_user = user
        return view(*args, **kwargs)

    return wrapper


def admin_required(view):
    """Require a valid token whose user has the admin role."""

    @auth_required
    @wraps(view)
    def wrapper(*args, **kwargs):
        if g.api_user.role != "admin":
            return jsonify({"error": "You are not authorized to access this page."}), 403
        return view(*args, **kwargs)

    return wrapper


def password_problem(password, confirm=None):
    """Password rules shared by registration and password changes."""
    if not password:
        return "Password is required"
    if confirm is not None and password != confirm:
        return "Passwords do not match"
    if len(password) < MIN_PASSWORD_LENGTH:
        return "Password too weak"
    return None


def check_password(user, raw_password):
    """Verify a password, also accepting legacy plain-text rows."""
    stored = user.password or ""
    if stored.startswith("$"):
        try:
            return verify_password(raw_password, stored)
        except Exception:
            return False
    return stored == raw_password


def upgrade_password(user, raw_password):
    """Hash legacy plain-text passwords after a successful login."""
    if not (user.password or "").startswith("$"):
        user.password = hash_password(raw_password)
        db.session.commit()


def log_activity(type=None, message="", user_id=None):
    db.session.add(Activity(type=type, message=message, user_id=user_id))
    db.session.commit()


def body():
    return request.get_json(silent=True) or {}


def error(message, status=400):
    return jsonify({"error": message}), status


def iso(value):
    return value.isoformat() if value else None


# ---------------------------------------------------------------------------
# Serializers
# ---------------------------------------------------------------------------
def user_json(user):
    return {"id": user.id, "username": user.username, "role": user.role}


def subject_json(subject):
    return {
        "id": subject.id,
        "name": subject.name,
        "description": subject.description or "",
        "quiz_count": len(subject.quizzes),
    }


def quiz_json(quiz):
    return {
        "id": quiz.id,
        "title": quiz.title,
        "subject_id": quiz.subject_id,
        "subject": quiz.subject.name if quiz.subject else "",
        "question_count": len(quiz.questions),
        "attempt_count": len(quiz.attempts),
        "created_at": iso(quiz.created_at),
    }


def question_json(question, include_answer=False):
    data = {
        "id": question.id,
        "quiz_id": question.quiz_id,
        "question_text": question.question_text,
        "options": [
            question.option1,
            question.option2,
            question.option3,
            question.option4,
        ],
        "marks": question.marks or 1,
    }
    if include_answer:
        data["correct_option"] = question.correct_option
    return data


def attempt_summary(attempt):
    total = attempt.total_marks or 0
    quiz = attempt.quiz
    subject = quiz.subject.name if quiz and quiz.subject else ""
    return {
        "id": attempt.id,
        "quiz_id": attempt.quiz_id,
        "quiz_title": quiz.title if quiz else "Deleted quiz",
        "subject": subject,
        "score": attempt.score or 0,
        "total_marks": total,
        "total_questions": attempt.total_questions or 0,
        "percentage": int(round((attempt.score or 0) / total * 100)) if total else 0,
        "timestamp": iso(attempt.timestamp),
    }


def attempt_detail(attempt):
    questions = list(attempt.quiz.questions) if attempt.quiz else []
    answers = {a.question_id: a.selected_option for a in attempt.answers}

    review = []
    correct = wrong = attempted = 0

    for question in questions:
        selected = answers.get(question.id)
        is_correct = selected == question.correct_option

        if selected:
            attempted += 1
        if is_correct:
            correct += 1
        elif selected:
            wrong += 1

        review.append(
            {
                "id": question.id,
                "question_text": question.question_text,
                "options": [
                    question.option1,
                    question.option2,
                    question.option3,
                    question.option4,
                ],
                "marks": question.marks or 1,
                "selected": selected,
                "correct_option": question.correct_option,
                "is_correct": is_correct,
            }
        )

    data = attempt_summary(attempt)
    data.update(
        {
            "correct": correct,
            "wrong": wrong,
            "attempted": attempted,
            "review": review,
        }
    )
    return data


def delete_quiz_tree(quiz):
    """Remove a quiz together with its questions, attempts and answers."""
    attempt_ids = [a.id for a in quiz.attempts]
    if attempt_ids:
        # Answers only exist for attempts of this quiz, so deleting by
        # attempt id also clears the answers of its questions.
        AttemptAnswer.query.filter(
            AttemptAnswer.attempt_id.in_(attempt_ids)
        ).delete(synchronize_session=False)

    for attempt in list(quiz.attempts):
        db.session.delete(attempt)

    for question in list(quiz.questions):
        db.session.delete(question)

    db.session.delete(quiz)


def parse_question_payload(data):
    """Validate and normalise a question payload."""
    text = (data.get("question_text") or "").strip()
    options = [
        str(data.get(key) or "").strip()
        for key in ("option1", "option2", "option3", "option4")
    ]

    try:
        correct = int(data.get("correct_option"))
    except (TypeError, ValueError):
        correct = 0

    try:
        marks = int(data.get("marks") or 1)
    except (TypeError, ValueError):
        marks = 1

    if not text:
        return None, "Question text is required"
    if not all(options):
        return None, "All four options are required"
    if correct not in (1, 2, 3, 4):
        return None, "Select the correct option (1-4)"
    if marks < 1:
        marks = 1

    return {
        "question_text": text,
        "option1": options[0],
        "option2": options[1],
        "option3": options[2],
        "option4": options[3],
        "correct_option": correct,
        "marks": marks,
    }, None


# ---------------------------------------------------------------------------
# Authentication
# ---------------------------------------------------------------------------
@api.post("/auth/register")
def register():
    data = body()
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""

    if not username or not password:
        return error("All fields required")

    problem = password_problem(password, data.get("confirm_password"))
    if problem:
        return error(problem)

    if User.query.filter_by(username=username).first():
        return error("User already exists")

    user = User(
        username=username,
        password=hash_password(password),
        role="student",
        active=True,
        fs_uniquifier=uuid.uuid4().hex,
    )
    student_role = Role.query.filter_by(name="student").first()
    if student_role:
        user.roles.append(student_role)

    db.session.add(user)
    db.session.commit()

    log_activity(
        type="system", message=f"User {username} Registered", user_id=user.id
    )

    return jsonify({"message": "Registered successfully, please login"}), 201


@api.post("/auth/login")
def login():
    data = body()
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""

    user = User.query.filter_by(username=username).first()

    if not user or not check_password(user, password):
        return error("Invalid credentials", 401)

    if not user.active:
        return error("This account has been disabled.", 403)

    upgrade_password(user, password)
    log_activity(
        type="system", message=f"User {user.username} logged in", user_id=user.id
    )

    return jsonify({"token": issue_token(user), "user": user_json(user)})


@api.get("/auth/me")
@auth_required
def me():
    user = g.api_user
    attempts_count = None
    avg_score = None

    if user.role == "student":
        attempts = Attempt.query.filter_by(user_id=user.id).all()
        attempts_count = len(attempts)
        percentages = [
            (a.score or 0) / a.total_marks * 100 for a in attempts if a.total_marks
        ]
        avg_score = round(sum(percentages) / len(percentages), 2) if percentages else 0

    return jsonify(
        {
            "user": user_json(user),
            "attempts_count": attempts_count,
            "avg_score": avg_score,
        }
    )


@api.post("/auth/change-password")
@auth_required
def change_password():
    user = g.api_user
    data = body()

    current = data.get("current_password") or ""
    new = data.get("new_password") or ""
    confirm = data.get("confirm_password") or ""

    if not check_password(user, current):
        return error("Current password is incorrect")

    problem = password_problem(new, confirm)
    if problem:
        return error(problem)

    user.password = hash_password(new)
    db.session.commit()

    log_activity(
        type="system",
        message=f"User {user.username} changed their password",
        user_id=user.id,
    )

    return jsonify({"message": "Password updated successfully"})


# ---------------------------------------------------------------------------
# Student dashboard / catalogue
# ---------------------------------------------------------------------------
@api.get("/dashboard")
@auth_required
def dashboard():
    user = g.api_user

    subjects_count = Subject.query.count()
    quizzes_count = Quiz.query.count()
    questions_count = Question.query.count()
    attempted_count = Attempt.query.filter_by(user_id=user.id).count()

    activities = (
        Activity.query.filter_by(user_id=user.id)
        .filter(Activity.type.notin_(["quiz", "subject", "admin"]))
        .order_by(Activity.timestamp.desc())
        .limit(5)
        .all()
    )

    total_scored = 0
    total_possible = 0
    subject_scores = {}

    for attempt in Attempt.query.filter_by(user_id=user.id).all():
        if not attempt.quiz:
            continue
        name = attempt.quiz.subject.name if attempt.quiz.subject else "-"
        subject_scores.setdefault(name, [0, 0])
        subject_scores[name][0] += attempt.score or 0
        subject_scores[name][1] += attempt.total_marks or 0
        total_scored += attempt.score or 0
        total_possible += attempt.total_marks or 0

    avg_score = round(total_scored / total_possible * 100) if total_possible else 0

    best_subject = "-"
    weak_subject = "-"
    best_pct = None
    weak_pct = None

    for name, (scored, total) in subject_scores.items():
        if not total:
            continue
        pct = scored / total * 100
        if best_pct is None or pct > best_pct:
            best_pct, best_subject = pct, name
        if weak_pct is None or pct < weak_pct:
            weak_pct, weak_subject = pct, name

    return jsonify(
        {
            "subjects_count": subjects_count,
            "quizzes_count": quizzes_count,
            "questions_count": questions_count,
            "attempted_count": attempted_count,
            "avg_score": avg_score,
            "best_subject": best_subject,
            "weak_subject": weak_subject,
            "activities": [
                {"id": a.id, "type": a.type, "message": a.message,
                 "timestamp": iso(a.timestamp)}
                for a in activities
            ],
        }
    )


@api.get("/subjects")
@auth_required
def list_subjects():
    subjects = Subject.query.order_by(Subject.id.desc()).all()
    return jsonify({"subjects": [subject_json(s) for s in subjects]})


@api.get("/subjects/<int:subject_id>/quizzes")
@auth_required
def subject_quizzes(subject_id):
    subject = db.session.get(Subject, subject_id)
    if not subject:
        return error("Subject not found", 404)

    quizzes = (
        Quiz.query.filter_by(subject_id=subject_id)
        .order_by(Quiz.created_at.desc())
        .all()
    )
    return jsonify(
        {
            "subject": subject_json(subject),
            "quizzes": [quiz_json(q) for q in quizzes],
        }
    )


@api.get("/quizzes")
@auth_required
def list_quizzes():
    quizzes = Quiz.query.order_by(Quiz.created_at.desc()).all()
    return jsonify({"quizzes": [quiz_json(q) for q in quizzes]})


def _quiz_with_questions(quiz_id, include_answers):
    quiz = db.session.get(Quiz, quiz_id)
    if not quiz:
        return None
    questions = Question.query.filter_by(quiz_id=quiz_id).all()
    return {
        "quiz": quiz_json(quiz),
        "questions": [question_json(q, include_answer=include_answers) for q in questions],
    }


@api.get("/quizzes/<int:quiz_id>")
@auth_required
def get_quiz(quiz_id):
    payload = _quiz_with_questions(quiz_id, include_answers=False)
    if not payload:
        return error("Quiz not found", 404)
    return jsonify(payload)


# ---------------------------------------------------------------------------
# Attempts
# ---------------------------------------------------------------------------
@api.post("/quizzes/<int:quiz_id>/attempt")
@auth_required
def submit_attempt(quiz_id):
    user = g.api_user

    if user.role != "student":
        return error("Unauthorized access", 403)

    quiz = db.session.get(Quiz, quiz_id)
    if not quiz:
        return error("Quiz not found", 404)

    questions = Question.query.filter_by(quiz_id=quiz_id).all()
    if not questions:
        return error("The quiz is not available for now, please try later")

    raw_answers = body().get("answers") or {}
    if not isinstance(raw_answers, dict):
        return error("Answers must be an object of question_id -> option")

    selected_answers = {}
    for question in questions:
        raw = raw_answers.get(str(question.id), raw_answers.get(question.id))
        if raw in (None, ""):
            continue
        try:
            option = int(raw)
        except (TypeError, ValueError):
            return error("Each answer must be an option number (1-4)")
        if option not in (1, 2, 3, 4):
            return error("Each answer must be an option number (1-4)")
        selected_answers[question.id] = option

    if len(selected_answers) < len(questions):
        return error("Please attempt all questions before submitting")

    total_marks = sum(q.marks or 1 for q in questions)
    score = sum(
        (q.marks or 1)
        for q in questions
        if selected_answers.get(q.id) == q.correct_option
    )

    attempt = Attempt(
        user_id=user.id,
        quiz_id=quiz_id,
        score=score,
        total_questions=len(questions),
        total_marks=total_marks,
    )
    db.session.add(attempt)
    db.session.commit()

    for question in questions:
        db.session.add(
            AttemptAnswer(
                attempt_id=attempt.id,
                question_id=question.id,
                selected_option=selected_answers.get(question.id),
            )
        )
    db.session.commit()

    log_activity(
        type="attempt",
        message=f"User {user.username} scored {score}/{total_marks} on {quiz.title}",
        user_id=user.id,
    )

    return jsonify(
        {"message": "Quiz submitted successfully", "attempt": attempt_detail(attempt)}
    ), 201


@api.get("/attempts")
@auth_required
def list_attempts():
    attempts = (
        Attempt.query.filter_by(user_id=g.api_user.id)
        .order_by(Attempt.timestamp.desc())
        .all()
    )
    return jsonify({"attempts": [attempt_summary(a) for a in attempts]})


@api.get("/attempts/<int:attempt_id>")
@auth_required
def get_attempt(attempt_id):
    attempt = db.session.get(Attempt, attempt_id)
    if not attempt:
        return error("Attempt not found", 404)

    user = g.api_user
    if attempt.user_id != user.id and user.role != "admin":
        return error("Unauthorized access", 403)

    return jsonify({"attempt": attempt_detail(attempt)})


# ---------------------------------------------------------------------------
# Admin: summary
# ---------------------------------------------------------------------------
@api.get("/admin/summary")
@admin_required
def admin_summary():
    activities = Activity.query.order_by(Activity.timestamp.desc()).limit(5).all()
    return jsonify(
        {
            "users_count": User.query.count(),
            "subjects_count": Subject.query.count(),
            "quizzes_count": Quiz.query.count(),
            "questions_count": Question.query.count(),
            "activities": [
                {"id": a.id, "type": a.type, "message": a.message,
                 "timestamp": iso(a.timestamp)}
                for a in activities
            ],
        }
    )


# ---------------------------------------------------------------------------
# Admin: subjects (CRUD)
# ---------------------------------------------------------------------------
@api.post("/subjects")
@admin_required
def create_subject():
    data = body()
    name = (data.get("name") or "").strip()
    description = (data.get("description") or "").strip()

    if not name:
        return error("Subject name is required")

    subject = Subject(name=name, description=description)
    db.session.add(subject)
    db.session.commit()

    log_activity(
        type="subject",
        message=f"Created subject '{name}'",
        user_id=g.api_user.id,
    )

    return jsonify({"message": "Subject created", "subject": subject_json(subject)}), 201


@api.get("/subjects/<int:subject_id>")
@auth_required
def get_subject(subject_id):
    subject = db.session.get(Subject, subject_id)
    if not subject:
        return error("Subject not found", 404)
    return jsonify({"subject": subject_json(subject)})


@api.put("/subjects/<int:subject_id>")
@admin_required
def update_subject(subject_id):
    subject = db.session.get(Subject, subject_id)
    if not subject:
        return error("Subject not found", 404)

    data = body()
    name = (data.get("name") or "").strip()
    description = (data.get("description") or "").strip()

    if not name:
        return error("Subject name is required")

    subject.name = name
    subject.description = description
    db.session.commit()

    log_activity(
        type="subject",
        message=f"Updated subject '{name}'",
        user_id=g.api_user.id,
    )

    return jsonify({"message": "Subject updated successfully",
                    "subject": subject_json(subject)})


@api.delete("/subjects/<int:subject_id>")
@admin_required
def delete_subject(subject_id):
    subject = db.session.get(Subject, subject_id)
    if not subject:
        return error("Subject not found", 404)

    name = subject.name
    for quiz in list(subject.quizzes):
        delete_quiz_tree(quiz)

    db.session.delete(subject)
    db.session.commit()

    log_activity(
        type="subject",
        message=f"Deleted subject '{name}'",
        user_id=g.api_user.id,
    )

    return jsonify({"message": "Subject deleted"})


# ---------------------------------------------------------------------------
# Admin: quizzes (CRUD)
# ---------------------------------------------------------------------------
@api.post("/quizzes")
@admin_required
def create_quiz():
    data = body()
    title = (data.get("title") or "").strip()

    try:
        subject_id = int(data.get("subject_id"))
    except (TypeError, ValueError):
        subject_id = None

    if not title or not subject_id:
        return error("All fields required")

    if not db.session.get(Subject, subject_id):
        return error("Subject not found", 404)

    quiz = Quiz(title=title, subject_id=subject_id)
    db.session.add(quiz)
    db.session.commit()

    log_activity(
        type="quiz",
        message=f"Created quiz '{title}'",
        user_id=g.api_user.id,
    )

    return jsonify({"message": "Quiz created", "quiz": quiz_json(quiz)}), 201


@api.put("/quizzes/<int:quiz_id>")
@admin_required
def update_quiz(quiz_id):
    quiz = db.session.get(Quiz, quiz_id)
    if not quiz:
        return error("Quiz not found", 404)

    data = body()
    title = (data.get("title") or "").strip()
    subject_id = data.get("subject_id", quiz.subject_id)

    if not title:
        return error("Quiz title is required")

    try:
        subject_id = int(subject_id)
    except (TypeError, ValueError):
        return error("Subject is required")

    if not db.session.get(Subject, subject_id):
        return error("Subject not found", 404)

    quiz.title = title
    quiz.subject_id = subject_id
    db.session.commit()

    log_activity(
        type="quiz",
        message=f"Updated quiz '{title}'",
        user_id=g.api_user.id,
    )

    return jsonify({"message": "Quiz updated successfully", "quiz": quiz_json(quiz)})


@api.delete("/quizzes/<int:quiz_id>")
@admin_required
def delete_quiz(quiz_id):
    quiz = db.session.get(Quiz, quiz_id)
    if not quiz:
        return error("Quiz not found", 404)

    title = quiz.title
    delete_quiz_tree(quiz)
    db.session.commit()

    log_activity(
        type="quiz",
        message=f"Deleted quiz '{title}'",
        user_id=g.api_user.id,
    )

    return jsonify({"message": "Quiz deleted"})


@api.get("/admin/quizzes/<int:quiz_id>")
@admin_required
def admin_get_quiz(quiz_id):
    payload = _quiz_with_questions(quiz_id, include_answers=True)
    if not payload:
        return error("Quiz not found", 404)
    return jsonify(payload)


# ---------------------------------------------------------------------------
# Admin: questions (CRUD)
# ---------------------------------------------------------------------------
@api.post("/quizzes/<int:quiz_id>/questions")
@admin_required
def add_question(quiz_id):
    quiz = db.session.get(Quiz, quiz_id)
    if not quiz:
        return error("Quiz not found", 404)

    values, problem = parse_question_payload(body())
    if problem:
        return error(problem)

    question = Question(quiz_id=quiz_id, **values)
    db.session.add(question)
    db.session.commit()

    return jsonify(
        {"message": "Question added", "question": question_json(question, True)}
    ), 201


@api.put("/questions/<int:question_id>")
@admin_required
def update_question(question_id):
    question = db.session.get(Question, question_id)
    if not question:
        return error("Question not found", 404)

    values, problem = parse_question_payload(body())
    if problem:
        return error(problem)

    for key, value in values.items():
        setattr(question, key, value)
    db.session.commit()

    return jsonify(
        {"message": "Question updated successfully",
         "question": question_json(question, True)}
    )


@api.delete("/questions/<int:question_id>")
@admin_required
def delete_question(question_id):
    question = db.session.get(Question, question_id)
    if not question:
        return error("Question not found", 404)

    AttemptAnswer.query.filter_by(question_id=question.id).delete(
        synchronize_session=False
    )
    db.session.delete(question)
    db.session.commit()

    return jsonify({"message": "Question deleted"})


# ---------------------------------------------------------------------------
# Admin: results
# ---------------------------------------------------------------------------
@api.get("/admin/attempts")
@admin_required
def admin_attempts():
    quiz_id = request.args.get("quiz_id", type=int)

    query = Attempt.query
    if quiz_id:
        query = query.filter_by(quiz_id=quiz_id)

    attempts = query.order_by(Attempt.timestamp.desc()).all()
    payload = []
    for attempt in attempts:
        item = attempt_summary(attempt)
        item["username"] = attempt.user.username if attempt.user else "deleted user"
        payload.append(item)

    quizzes = Quiz.query.order_by(Quiz.title.asc()).all()

    return jsonify(
        {
            "attempts": payload,
            "quizzes": [{"id": q.id, "title": q.title} for q in quizzes],
        }
    )
