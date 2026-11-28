/* Admin dashboard, subject/quiz/question management and results. */
(function () {
  function blankQuestion() {
    return {
      question_text: '',
      option1: '',
      option2: '',
      option3: '',
      option4: '',
      correct_option: 1,
      marks: 1
    };
  }

  const AdminDashboard = {
    data() {
      return { summary: null, loading: true };
    },
    mounted() {
      this.load();
    },
    template: `
      <div class="container">
        <h1>Admin Dashboard</h1>

        <div v-if="loading" class="spinner-note">Loading dashboard…</div>

        <template v-else-if="summary">
          <div class="stats">
            <div class="card">Subjects<span>{{ summary.subjects_count }}</span></div>
            <div class="card">Quizzes<span>{{ summary.quizzes_count }}</span></div>
            <div class="card">Questions<span>{{ summary.questions_count }}</span></div>
            <div class="card">Users<span>{{ summary.users_count }}</span></div>
          </div>

          <div class="section">
            <h2>Management Panel</h2>
            <div class="manage-grid">
              <div class="manage-card">
                <h3>Subjects</h3>
                <p>Create and manage subjects</p>
                <div class="actions">
                  <button @click="$router.push('/admin/subjects')">Manage</button>
                </div>
              </div>

              <div class="manage-card">
                <h3>Quizzes</h3>
                <p>Create quizzes under subjects</p>
                <div class="actions">
                  <button @click="$router.push('/admin/quizzes')">Manage</button>
                </div>
              </div>

              <div class="manage-card">
                <h3>Results</h3>
                <p>Track attempts and scores</p>
                <div class="actions">
                  <button @click="$router.push('/admin/results')">Manage</button>
                </div>
              </div>
            </div>
          </div>

          <div class="section">
            <h2>Recent Activity</h2>

            <div v-if="!summary.activities.length">
              <p>No recent activity</p>
            </div>

            <div v-for="activity in summary.activities" :key="activity.id" class="activity-item">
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
          const { data } = await qm.http.get('/admin/summary');
          this.summary = data;
        } catch (error) {
          qm.setFlash(qm.errorMessage(error), 'error');
        } finally {
          this.loading = false;
        }
      }
    }
  };

  const AdminSubjects = {
    data() {
      return {
        subjects: [],
        loading: true,
        showForm: false,
        editingId: null,
        form: { name: '', description: '' },
        saving: false,
        error: ''
      };
    },
    mounted() {
      this.load();
    },
    template: `
      <div class="container">
        <div class="header">
          <h1>Subjects</h1>
          <button class="btn primary" @click="startCreate">+ Add Subject</button>
        </div>

        <div v-if="showForm" class="form-wrapper" style="margin-top: 0; margin-bottom: 24px;">
          <div class="form-card">
            <h2>{{ editingId ? 'Edit Subject' : 'Create Subject' }}</h2>
            <p class="subtitle">{{ editingId ? 'Update this subject' : 'Add a new subject' }}</p>

            <div v-if="error" class="form-error">{{ error }}</div>

            <form @submit.prevent="save">
              <div class="input-group">
                <label>Subject Name</label>
                <input type="text" v-model.trim="form.name" required>
              </div>

              <div class="input-group">
                <label>Description</label>
                <textarea v-model="form.description" placeholder="Optional description"></textarea>
              </div>

              <div class="form-actions">
                <button type="button" class="btn secondary" @click="cancel">Cancel</button>
                <button type="submit" class="btn primary" :disabled="saving">
                  {{ saving ? 'Saving…' : 'Save' }}
                </button>
              </div>
            </form>
          </div>
        </div>

        <div v-if="loading" class="spinner-note">Loading subjects…</div>

        <div v-else class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Description</th>
                <th>Quizzes</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!subjects.length">
                <td colspan="4">No subjects found</td>
              </tr>
              <tr v-for="subject in subjects" :key="subject.id">
                <td>{{ subject.name }}</td>
                <td>{{ subject.description || '—' }}</td>
                <td>{{ subject.quiz_count }}</td>
                <td>
                  <div class="row-actions">
                    <button class="btn small" @click="startEdit(subject)">Edit</button>
                    <button class="btn small danger" @click="remove(subject)">Delete</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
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
      },
      startCreate() {
        this.editingId = null;
        this.form = { name: '', description: '' };
        this.error = '';
        this.showForm = true;
      },
      startEdit(subject) {
        this.editingId = subject.id;
        this.form = { name: subject.name, description: subject.description };
        this.error = '';
        this.showForm = true;
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
      cancel() {
        this.showForm = false;
        this.editingId = null;
        this.form = { name: '', description: '' };
        this.error = '';
      },
      async save() {
        this.error = '';
        this.saving = true;
        try {
          if (this.editingId) {
            await qm.http.put('/subjects/' + this.editingId, this.form);
            qm.setFlash('Subject updated successfully', 'success');
          } else {
            await qm.http.post('/subjects', this.form);
            qm.setFlash('Subject created', 'success');
          }
          this.cancel();
          await this.load();
        } catch (error) {
          this.error = qm.errorMessage(error);
        } finally {
          this.saving = false;
        }
      },
      async remove(subject) {
        if (!window.confirm('Are you sure you want to delete this subject?')) {
          return;
        }
        try {
          await qm.http.delete('/subjects/' + subject.id);
          qm.setFlash('Subject deleted', 'success');
          await this.load();
        } catch (error) {
          qm.setFlash(qm.errorMessage(error), 'error');
        }
      }
    }
  };

  const AdminQuizzes = {
    data() {
      return {
        quizzes: [],
        subjects: [],
        loading: true,
        showForm: false,
        form: { title: '', subject_id: '' },
        saving: false,
        error: '',
        search: ''
      };
    },
    computed: {
      filtered() {
        const term = this.search.trim().toLowerCase();
        if (!term) {
          return this.quizzes;
        }
        return this.quizzes.filter(function (quiz) {
          return quiz.title.toLowerCase().indexOf(term) !== -1;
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
          <button class="btn-add" @click="startCreate">+ Add Quiz</button>
        </div>

        <div v-if="showForm" class="form-wrapper" style="margin-top: 0; margin-bottom: 24px;">
          <div class="form-card">
            <h2>Create Quiz</h2>
            <p class="subtitle">Add a quiz under a subject</p>

            <div v-if="!subjects.length" class="form-error">
              Create a subject first.
            </div>
            <div v-if="error" class="form-error">{{ error }}</div>

            <form @submit.prevent="save">
              <div class="input-group">
                <label>Quiz Title</label>
                <input type="text" v-model.trim="form.title" required>
              </div>

              <div class="input-group">
                <label>Subject</label>
                <select v-model="form.subject_id" required>
                  <option value="" disabled>Select a subject</option>
                  <option v-for="subject in subjects" :key="subject.id" :value="subject.id">
                    {{ subject.name }}
                  </option>
                </select>
              </div>

              <div class="form-actions">
                <button type="button" class="btn secondary" @click="cancel">Cancel</button>
                <button type="submit" class="btn primary" :disabled="saving">Save</button>
              </div>
            </form>
          </div>
        </div>

        <input type="text" class="search-bar" v-model="search" placeholder="Search quizzes...">

        <div v-if="loading" class="spinner-note">Loading quizzes…</div>
        <div v-else-if="!filtered.length" class="empty-state">No quizzes found</div>

        <div v-else class="quiz-grid">
          <div v-for="quiz in filtered" :key="quiz.id" class="quiz-card">
            <h3>{{ quiz.title }}</h3>

            <p>Subject: {{ quiz.subject }}</p>
            <p>Questions: {{ quiz.question_count }}</p>

            <div class="card-actions">
              <button class="btn btn-view" @click="$router.push('/admin/quizzes/' + quiz.id)">
                View
              </button>
              <button class="btn btn-delete" @click="remove(quiz)">Delete</button>
            </div>
          </div>
        </div>
      </div>
    `,
    methods: {
      async load() {
        this.loading = true;
        try {
          const [quizResponse, subjectResponse] = await Promise.all([
            qm.http.get('/quizzes'),
            qm.http.get('/subjects')
          ]);
          this.quizzes = quizResponse.data.quizzes;
          this.subjects = subjectResponse.data.subjects;
        } catch (error) {
          qm.setFlash(qm.errorMessage(error), 'error');
        } finally {
          this.loading = false;
        }
      },
      startCreate() {
        this.showForm = true;
        this.form = { title: '', subject_id: '' };
        this.error = '';
      },
      cancel() {
        this.showForm = false;
        this.form = { title: '', subject_id: '' };
        this.error = '';
      },
      async save() {
        this.error = '';
        this.saving = true;
        try {
          await qm.http.post('/quizzes', this.form);
          qm.setFlash('Quiz created', 'success');
          this.cancel();
          await this.load();
        } catch (error) {
          this.error = qm.errorMessage(error);
        } finally {
          this.saving = false;
        }
      },
      async remove(quiz) {
        if (!window.confirm('Delete this quiz?')) {
          return;
        }
        try {
          await qm.http.delete('/quizzes/' + quiz.id);
          qm.setFlash('Quiz deleted', 'success');
          await this.load();
        } catch (error) {
          qm.setFlash(qm.errorMessage(error), 'error');
        }
      }
    }
  };

  const AdminQuizDetail = {
    data() {
      return {
        quiz: null,
        questions: [],
        loading: true,
        editingId: null,
        saving: false,
        error: '',
        form: blankQuestion()
      };
    },
    mounted() {
      this.load();
    },
    template: `
      <div class="container">
        <div v-if="loading" class="spinner-note">Loading quiz…</div>

        <template v-else-if="quiz">
          <div class="header">
            <div>
              <h1>{{ quiz.title }}</h1>
              <p class="subtitle">Subject: {{ quiz.subject }} · {{ questions.length }} questions</p>
            </div>
            <button class="btn secondary" @click="$router.push('/admin/quizzes')">← All Quizzes</button>
          </div>

          <div class="form-wrapper" style="margin-top: 0;">
            <div class="form-card wide">
              <h2>{{ editingId ? 'Edit Question' : 'Add Question' }}</h2>
              <p class="subtitle">Select the correct answer with the radio button</p>

              <div v-if="error" class="form-error">{{ error }}</div>

              <form @submit.prevent="save">
                <div class="input-group">
                  <label>Question</label>
                  <textarea v-model.trim="form.question_text" placeholder="Enter your question" required></textarea>
                </div>

                <div class="input-group">
                  <label>Options</label>

                  <div class="option-row" v-for="n in 4" :key="n">
                    <input type="radio" name="correct_option" :value="n" v-model.number="form.correct_option" required>
                    <input type="text" :placeholder="'Option ' + n" v-model.trim="form['option' + n]" required>
                  </div>

                  <small>Select the correct answer</small>
                </div>

                <div class="input-group">
                  <label>Marks</label>
                  <input type="number" v-model.number="form.marks" min="1">
                </div>

                <div class="form-actions">
                  <button type="button" class="btn secondary" @click="cancelEdit">
                    {{ editingId ? 'Cancel Edit' : 'Clear' }}
                  </button>
                  <button type="submit" class="btn primary" :disabled="saving">
                    {{ saving ? 'Saving…' : 'Save Question' }}
                  </button>
                </div>
              </form>
            </div>
          </div>

          <div class="question-list" style="margin-top: 24px;">
            <div v-if="!questions.length" class="empty-state">No questions added yet.</div>

            <div v-for="(question, index) in questions" :key="question.id" class="question-card">
              <div class="question-header">
                <h3>{{ index + 1 }}. {{ question.question_text }}</h3>

                <div class="row-actions">
                  <button class="btn small" @click="startEdit(question)">Edit</button>
                  <button class="btn small danger" @click="remove(question)">Delete</button>
                </div>
              </div>

              <ul class="options">
                <li v-for="(option, optionIndex) in question.options" :key="optionIndex"
                    :class="{ correct: optionIndex + 1 === question.correct_option }">
                  {{ option }}
                </li>
              </ul>

              <p class="muted">{{ question.marks }} marks</p>
            </div>
          </div>
        </template>
      </div>
    `,
    methods: {
      async load() {
        this.loading = true;
        try {
          const { data } = await qm.http.get('/admin/quizzes/' + this.$route.params.id);
          this.quiz = data.quiz;
          this.questions = data.questions;
        } catch (error) {
          qm.setFlash(qm.errorMessage(error), 'error');
          this.$router.push('/admin/quizzes');
        } finally {
          this.loading = false;
        }
      },
      startEdit(question) {
        this.editingId = question.id;
        this.form = {
          question_text: question.question_text,
          option1: question.options[0],
          option2: question.options[1],
          option3: question.options[2],
          option4: question.options[3],
          correct_option: question.correct_option,
          marks: question.marks
        };
        this.error = '';
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
      cancelEdit() {
        this.editingId = null;
        this.form = blankQuestion();
        this.error = '';
      },
      async save() {
        this.error = '';
        this.saving = true;
        try {
          if (this.editingId) {
            await qm.http.put('/questions/' + this.editingId, this.form);
            qm.setFlash('Question updated successfully', 'success');
          } else {
            await qm.http.post('/quizzes/' + this.quiz.id + '/questions', this.form);
            qm.setFlash('Question added', 'success');
          }
          this.cancelEdit();
          await this.load();
        } catch (error) {
          this.error = qm.errorMessage(error);
        } finally {
          this.saving = false;
        }
      },
      async remove(question) {
        if (!window.confirm('Are you sure you want to delete this question?')) {
          return;
        }
        try {
          await qm.http.delete('/questions/' + question.id);
          qm.setFlash('Question deleted', 'success');
          await this.load();
        } catch (error) {
          qm.setFlash(qm.errorMessage(error), 'error');
        }
      }
    }
  };

  const AdminResults = {
    data() {
      return {
        attempts: [],
        quizzes: [],
        quizId: '',
        search: '',
        loading: true
      };
    },
    computed: {
      filtered() {
        const term = this.search.trim().toLowerCase();
        if (!term) {
          return this.attempts;
        }
        return this.attempts.filter(function (attempt) {
          return (
            (attempt.username || '').toLowerCase().indexOf(term) !== -1 ||
            (attempt.quiz_title || '').toLowerCase().indexOf(term) !== -1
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
          <h1>Results</h1>
          <p>View student quiz attempts</p>
        </div>

        <div class="filters">
          <select v-model="quizId" @change="load">
            <option value="">All Quizzes</option>
            <option v-for="quiz in quizzes" :key="quiz.id" :value="quiz.id">{{ quiz.title }}</option>
          </select>

          <input type="text" v-model="search" placeholder="Search by username">
        </div>

        <div v-if="loading" class="spinner-note">Loading results…</div>

        <div v-else class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Username</th>
                <th>Quiz</th>
                <th>Score</th>
                <th>Percentage</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!filtered.length">
                <td colspan="5">No attempts found</td>
              </tr>
              <tr v-for="attempt in filtered" :key="attempt.id">
                <td>{{ attempt.username }}</td>
                <td>{{ attempt.quiz_title }}</td>
                <td>{{ attempt.score }} / {{ attempt.total_marks }}</td>
                <td>
                  <span class="percentage" :class="qm.scoreTone(attempt.percentage)">
                    {{ attempt.percentage }}%
                  </span>
                </td>
                <td>{{ fmt(attempt.timestamp) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `,
    methods: {
      async load() {
        this.loading = true;
        try {
          const params = this.quizId ? { quiz_id: this.quizId } : {};
          const { data } = await qm.http.get('/admin/attempts', { params: params });
          this.attempts = data.attempts;
          this.quizzes = data.quizzes;
        } catch (error) {
          qm.setFlash(qm.errorMessage(error), 'error');
        } finally {
          this.loading = false;
        }
      }
    }
  };

  window.AdminViews = { AdminDashboard, AdminSubjects, AdminQuizzes, AdminQuizDetail, AdminResults };
})();
