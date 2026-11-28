/* Student dashboard, catalogue, quiz attempt and results pages. */
(function () {
  const StudentDashboard = {
    data() {
      return { stats: null, loading: true };
    },
    mounted() {
      this.load();
    },
    template: `
      <div class="container">
        <h1>Student Dashboard</h1>

        <div v-if="loading" class="spinner-note">Loading dashboard…</div>

        <template v-else-if="stats">
          <div class="stats">
            <div class="card">Subjects<br><span>{{ stats.subjects_count }}</span></div>
            <div class="card">Quizzes<br><span>{{ stats.quizzes_count }}</span></div>
            <div class="card">Questions<br><span>{{ stats.questions_count }}</span></div>
            <div class="card">Attempted<br><span>{{ stats.attempted_count }}</span></div>
          </div>

          <div class="section">
            <h2>Explore</h2>
            <div class="manage-grid">
              <div class="manage-card">
                <h3>Subjects</h3>
                <p>Browse all available subjects</p>
                <div class="actions">
                  <button @click="$router.push('/subjects')">View</button>
                </div>
              </div>

              <div class="manage-card">
                <h3>Quizzes</h3>
                <p>Attempt quizzes by topic</p>
                <div class="actions">
                  <button @click="$router.push('/quizzes')">View</button>
                </div>
              </div>

              <div class="manage-card">
                <h3>Results</h3>
                <p>Check your performance</p>
                <div class="actions">
                  <button @click="$router.push('/results')">View</button>
                </div>
              </div>
            </div>
          </div>

          <div class="section">
            <h2>Performance Snapshot</h2>
            <div class="manage-grid">
              <div class="manage-card">
                <h3>Average Score</h3>
                <p class="score-display">{{ stats.avg_score }}%</p>
              </div>
              <div class="manage-card">
                <h3>Best Subject</h3>
                <p class="score-display">{{ stats.best_subject }}</p>
              </div>
              <div class="manage-card">
                <h3>Weak Area</h3>
                <p class="score-display">{{ stats.weak_subject }}</p>
              </div>
            </div>
          </div>

          <div class="section">
            <h2>Recent Activity</h2>

            <div v-if="!stats.activities.length">
              <p>No recent activity</p>
            </div>

            <div v-for="activity in stats.activities" :key="activity.id" class="activity-item">
              <span class="tag" :class="activity.type">{{ activity.type }}</span>
              <span class="text">{{ activity.message }}</span>
              <span class="time">{{ fmt(activity.timestamp, true) }}</span>
            </div>
          </div>
        </template>
      </div>
    `,
    methods: {
      async load() {
        this.loading = true;
        try {
          const { data } = await qm.http.get('/dashboard');
          this.stats = data;
        } catch (error) {
          qm.setFlash(qm.errorMessage(error), 'error');
        } finally {
          this.loading = false;
        }
      }
    }
  };

  const StudentSubjects = {
    data() {
      return { subjects: [], loading: true, search: '' };
    },
    computed: {
      filtered() {
        const term = this.search.trim().toLowerCase();
        if (!term) {
          return this.subjects;
        }
        return this.subjects.filter(function (subject) {
          return (
            subject.name.toLowerCase().indexOf(term) !== -1 ||
            (subject.description || '').toLowerCase().indexOf(term) !== -1
          );
        });
      }
    },
    mounted() {
      this.load();
    },
    template: `
      <div class="container">
        <div class="header">
          <div>
            <h1>Subjects</h1>
            <p class="subtitle">Choose a subject to explore quizzes</p>
          </div>
        </div>

        <div class="top-bar">
          <input type="text" v-model="search" placeholder="Search subjects...">
        </div>

        <div v-if="loading" class="spinner-note">Loading subjects…</div>

        <div v-else-if="!filtered.length" class="empty-state">No subjects found.</div>

        <div v-else class="subject-grid">
          <div v-for="subject in filtered" :key="subject.id" class="subject-card">
            <div class="subject-top">
              <div class="badge">{{ subject.name.slice(0, 4).toUpperCase() }}</div>
              <span class="count">{{ subject.quiz_count }} quizzes</span>
            </div>

            <h3>{{ subject.name }}</h3>
            <p>{{ subject.description || 'No description available' }}</p>

            <div class="subject-bottom">
              <button class="btn view" @click="$router.push('/subjects/' + subject.id)">
                View Subject
              </button>
            </div>
          </div>
        </div>
      </div>
    `,
    methods: {
      async load() {
        this.loading = true;
        try {
          const { data } = await qm.http.get('/subjects');
          this.subjects = data.subjects;
        } catch (error) {
          qm.setFlash(qm.errorMessage(error), 'error');
        } finally {
          this.loading = false;
        }
      }
    }
  };

  const SubjectQuizzes = {
    data() {
      return { subject: null, quizzes: [], loading: true };
    },
    mounted() {
      this.load();
    },
    template: `
      <div class="container">
        <div class="header">
          <div>
            <h1>{{ subject ? subject.name + ' Quizzes' : 'Quizzes' }}</h1>
            <p class="subtitle">Select a quiz to attempt</p>
          </div>
        </div>

        <button class="btn secondary" @click="$router.push('/subjects')">← Back to Subjects</button>

        <div v-if="loading" class="spinner-note">Loading quizzes…</div>

        <div v-else-if="!quizzes.length" class="empty-state">No quizzes available.</div>

        <div v-else class="quiz-grid" style="margin-top: 20px;">
          <div v-for="quiz in quizzes" :key="quiz.id" class="quiz-card">
            <div class="quiz-top">
              <span class="tag" :class="difficulty(quiz.question_count)">{{ difficultyLabel(quiz.question_count) }}</span>
              <span class="meta">{{ quiz.question_count }} Questions</span>
            </div>

            <h3>{{ quiz.title }}</h3>
            <p>Created: {{ fmt(quiz.created_at) }}</p>

            <div class="quiz-bottom">
              <span class="small"></span>
              <button class="btn attempt" @click="$router.push('/quiz/' + quiz.id + '/attempt')">
                Attempt
              </button>
            </div>
          </div>
        </div>
      </div>
    `,
    methods: {
      async load() {
        this.loading = true;
        try {
          const { data } = await qm.http.get('/subjects/' + this.$route.params.id + '/quizzes');
          this.subject = data.subject;
          this.quizzes = data.quizzes;
        } catch (error) {
          qm.setFlash(qm.errorMessage(error), 'error');
        } finally {
          this.loading = false;
        }
      },
      difficulty(count) {
        if (count <= 10) {
          return 'easy';
        }
        if (count <= 15) {
          return 'medium';
        }
        return 'hard';
      },
      difficultyLabel(count) {
        const level = this.difficulty(count);
        return level.charAt(0).toUpperCase() + level.slice(1);
      }
    }
  };

  const AllQuizzes = {
    data() {
      return { quizzes: [], subjects: [], loading: true, search: '', subjectFilter: '' };
    },
    computed: {
      filtered() {
        const term = this.search.trim().toLowerCase();
        const subject = this.subjectFilter;
        return this.quizzes.filter(function (quiz) {
          const matchesTerm = !term || quiz.title.toLowerCase().indexOf(term) !== -1;
          const matchesSubject = !subject || quiz.subject === subject;
          return matchesTerm && matchesSubject;
        });
      }
    },
    mounted() {
      this.load();
    },
    template: `
      <div class="container">
        <div class="header">
          <h1>All Quizzes</h1>
          <p class="subtitle">Browse and attempt quizzes across all subjects</p>
        </div>

        <div class="top-bar">
          <input type="text" v-model="search" placeholder="Search quizzes...">
          <select v-model="subjectFilter">
            <option value="">All Subjects</option>
            <option v-for="name in subjects" :key="name" :value="name">{{ name }}</option>
          </select>
        </div>

        <div v-if="loading" class="spinner-note">Loading quizzes…</div>
        <div v-else-if="!filtered.length" class="empty-state">No quizzes found.</div>

        <div v-else class="quiz-grid">
          <div v-for="quiz in filtered" :key="quiz.id" class="quiz-card">
            <div class="quiz-top">
              <span class="tag easy">Easy</span>
              <span class="subject">{{ quiz.subject }}</span>
            </div>

            <h3>{{ quiz.title }}</h3>
            <p class="small">Questions: {{ quiz.question_count }}</p>
            <p class="small">Attempts: {{ quiz.attempt_count }}</p>

            <div class="quiz-bottom">
              <span class="small">Created: {{ fmt(quiz.created_at) }}</span>
              <button class="btn attempt" @click="$router.push('/quiz/' + quiz.id + '/attempt')">
                Attempt
              </button>
            </div>
          </div>
        </div>
      </div>
    `,
    methods: {
      async load() {
        this.loading = true;
        try {
          const { data } = await qm.http.get('/quizzes');
          this.quizzes = data.quizzes;
          this.subjects = data.quizzes
            .map(function (quiz) {
              return quiz.subject;
            })
            .filter(function (name, index, names) {
              return name && names.indexOf(name) === index;
            });
        } catch (error) {
          qm.setFlash(qm.errorMessage(error), 'error');
        } finally {
          this.loading = false;
        }
      }
    }
  };

  const AttemptQuiz = {
    data() {
      return {
        quiz: null,
        questions: [],
        answers: {},
        loading: true,
        submitting: false,
        error: ''
      };
    },
    mounted() {
      this.load();
    },
    template: `
      <div class="attempt-page">
        <div v-if="loading" class="spinner-note">Loading quiz…</div>

        <template v-else-if="quiz">
          <div class="quiz-header">
            <h2>{{ quiz.title }}</h2>
            <span class="marks">{{ quiz.subject }}</span>
          </div>

          <div v-if="error" class="form-error">{{ error }}</div>

          <div v-for="(question, index) in questions" :key="question.id" class="question-card">
            <div class="question-top">
              <h3>Q{{ index + 1 }}. {{ question.question_text }}</h3>
              <span class="marks">{{ question.marks }} marks</span>
            </div>

            <label v-for="(option, optionIndex) in question.options" :key="optionIndex" class="option">
              <input type="radio" :name="'question_' + question.id"
                     :value="optionIndex + 1" v-model="answers[question.id]">
              {{ option }}
            </label>
          </div>

          <div class="submit-bar">
            <span class="attempt-hint">Attempt all questions before submitting</span>
            <button class="submit-btn" :disabled="submitting" @click="submit">
              {{ submitting ? 'Submitting…' : 'Submit Quiz' }}
            </button>
          </div>
        </template>
      </div>
    `,
    methods: {
      async load() {
        this.loading = true;
        try {
          const { data } = await qm.http.get('/quizzes/' + this.$route.params.id);
          this.quiz = data.quiz;
          this.questions = data.questions;
        } catch (error) {
          qm.setFlash(qm.errorMessage(error), 'error');
          this.$router.push('/quizzes');
        } finally {
          this.loading = false;
        }
      },
      async submit() {
        this.error = '';

        const unanswered = this.questions.filter((question) => !this.answers[question.id]);
        if (unanswered.length) {
          this.error = 'Please attempt all questions before submitting';
          return;
        }

        this.submitting = true;
        try {
          const { data } = await qm.http.post('/quizzes/' + this.quiz.id + '/attempt', {
            answers: this.answers
          });
          qm.setFlash(data.message || 'Quiz submitted successfully', 'success');
          this.$router.push('/attempts/' + data.attempt.id);
        } catch (error) {
          this.error = qm.errorMessage(error);
        } finally {
          this.submitting = false;
        }
      }
    }
  };

  const AttemptResult = {
    data() {
      return { attempt: null, loading: true };
    },
    mounted() {
      this.load();
    },
    computed: {
      circleClass() {
        if (!this.attempt) {
          return '';
        }
        if (this.attempt.percentage < 40) {
          return 'score-low';
        }
        if (this.attempt.percentage < 70) {
          return 'score-medium';
        }
        return 'score-high';
      }
    },
    template: `
      <div class="container">
        <div v-if="loading" class="spinner-note">Loading result…</div>

        <template v-else-if="attempt">
          <div class="result-card">
            <h2>Quiz Completed</h2>

            <div class="score-circle" :class="circleClass">
              <span>{{ attempt.percentage }}%</span>
            </div>

            <div class="result-details">
              <p><strong>Score:</strong> {{ attempt.score }} / {{ attempt.total_marks }}</p>
              <p><strong>Correct:</strong> {{ attempt.correct }}</p>
              <p><strong>Wrong:</strong> {{ attempt.wrong }}</p>
              <p><strong>Attempted:</strong> {{ attempt.attempted }}</p>
            </div>

            <div class="result-actions">
              <button class="btn retry" @click="$router.push('/quiz/' + attempt.quiz_id + '/attempt')">
                Retry Quiz
              </button>
              <button class="btn dashboard" @click="$router.push('/home')">
                Back to Dashboard
              </button>
            </div>
          </div>

          <div class="review-section">
            <h3>Review Answers</h3>

            <div v-for="(item, index) in attempt.review" :key="item.id"
                 class="review-card" :class="item.is_correct ? 'correct' : 'wrong'">
              <p><strong>Q{{ index + 1 }}:</strong> {{ item.question_text }}</p>

              <ul class="review-options">
                <li v-for="(option, optionIndex) in item.options" :key="optionIndex"
                    :class="{ correct: optionIndex + 1 === item.correct_option }">
                  {{ option }}
                </li>
              </ul>

              <p>
                Your Answer:
                <template v-if="item.selected">
                  {{ item.options[item.selected - 1] }}
                  <template v-if="item.is_correct"> ✅ </template>
                  <template v-else> ❌ </template>
                </template>
                <template v-else>Not Attempted ❌</template>
              </p>

              <p v-if="!item.is_correct">
                Correct Answer: {{ item.options[item.correct_option - 1] }}
              </p>
            </div>
          </div>
        </template>
      </div>
    `,
    methods: {
      async load() {
        this.loading = true;
        try {
          const { data } = await qm.http.get('/attempts/' + this.$route.params.id);
          this.attempt = data.attempt;
        } catch (error) {
          qm.setFlash(qm.errorMessage(error), 'error');
          this.$router.push('/results');
        } finally {
          this.loading = false;
        }
      }
    }
  };

  const StudentResults = {
    data() {
      return { attempts: [], loading: true };
    },
    mounted() {
      this.load();
    },
    template: `
      <div class="container">
        <div class="header">
          <h1>Your Results</h1>
          <p class="subtitle">Track your quiz performance over time</p>
        </div>

        <div v-if="loading" class="spinner-note">Loading results…</div>
        <div v-else-if="!attempts.length" class="empty-state">No quiz attempts yet.</div>

        <div v-else class="results-list">
          <div v-for="attempt in attempts" :key="attempt.id" class="result-row">
            <div class="left">
              <h3>{{ attempt.quiz_title }}</h3>
              <p class="meta">
                Subject: {{ attempt.subject }} | Attempted: {{ fmt(attempt.timestamp) }}
              </p>
            </div>

            <div class="middle">
              <span class="score" :class="qm.percentageClass(attempt.percentage)">
                {{ attempt.percentage }}%
              </span>
            </div>

            <div class="right">
              <button class="btn view" @click="$router.push('/attempts/' + attempt.id)">
                View Analysis
              </button>
            </div>
          </div>
        </div>
      </div>
    `,
    methods: {
      async load() {
        this.loading = true;
        try {
          const { data } = await qm.http.get('/attempts');
          this.attempts = data.attempts;
        } catch (error) {
          qm.setFlash(qm.errorMessage(error), 'error');
        } finally {
          this.loading = false;
        }
      }
    }
  };

  window.StudentViews = {
    StudentDashboard,
    StudentSubjects,
    SubjectQuizzes,
    AllQuizzes,
    AttemptQuiz,
    AttemptResult,
    StudentResults
  };
})();
