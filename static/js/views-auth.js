/* Landing, login, register and profile pages. */
(function () {
  const LandingView = {
    template: `
      <div class="auth-page">
        <div class="auth-box plain">
          <h1 class="auth-glow xl">Quiz Master</h1>
          <p class="auth-tagline">Quizzes for IITM BS. Grow your understanding</p>
          <div class="auth-actions">
            <router-link to="/login" class="auth-btn primary">Login</router-link>
            <router-link to="/register" class="auth-btn secondary">Register</router-link>
          </div>
        </div>
      </div>
    `
  };

  const LoginView = {
    data() {
      return {
        form: { username: '', password: '' },
        loading: false,
        error: ''
      };
    },
    template: `
      <div class="auth-page">
        <div class="auth-box">
          <h1 class="auth-glow">Login</h1>
          <p class="auth-tagline">Access your Quiz Master account</p>

          <div v-if="error" class="auth-error">{{ error }}</div>

          <form @submit.prevent="submit">
            <div class="auth-input">
              <label>Username</label>
              <input type="text" v-model.trim="form.username" placeholder="Enter username" required>
            </div>
            <div class="auth-input">
              <label>Password</label>
              <input type="password" v-model="form.password" placeholder="Enter password" required>
            </div>
            <button type="submit" class="auth-btn primary" :disabled="loading">
              {{ loading ? 'Logging in…' : 'Login' }}
            </button>
          </form>

          <p class="auth-footer">
            New user? <router-link to="/register" class="auth-link">Register</router-link>
          </p>
        </div>
      </div>
    `,
    methods: {
      async submit() {
        this.error = '';
        this.loading = true;
        try {
          const { data } = await qm.http.post('/auth/login', this.form);
          qm.setAuth(data);
          qm.setFlash('Welcome back, ' + data.user.username + '!', 'success');
          this.$router.push(data.user.role === 'admin' ? '/admin' : '/home');
        } catch (error) {
          this.error = qm.errorMessage(error, 'Invalid credentials');
        } finally {
          this.loading = false;
        }
      }
    }
  };

  const RegisterView = {
    data() {
      return {
        form: { username: '', password: '', confirm: '' },
        loading: false,
        error: ''
      };
    },
    template: `
      <div class="auth-page">
        <div class="auth-box">
          <h1 class="auth-glow">Register</h1>
          <p class="auth-tagline">Create your Quiz Master account</p>

          <div v-if="error" class="auth-error">{{ error }}</div>

          <form @submit.prevent="submit">
            <div class="auth-input">
              <label>Username</label>
              <input type="text" v-model.trim="form.username" placeholder="Choose a username" required>
            </div>
            <div class="auth-input">
              <label>Password</label>
              <input type="password" v-model="form.password" placeholder="Choose a password" required>
            </div>
            <div class="auth-input">
              <label>Confirm Password</label>
              <input type="password" v-model="form.confirm" placeholder="Repeat the password" required>
            </div>
            <button type="submit" class="auth-btn primary" :disabled="loading">
              {{ loading ? 'Creating account…' : 'Register' }}
            </button>
          </form>

          <p class="auth-footer">
            Already registered? <router-link to="/login" class="auth-link">Login</router-link>
          </p>
        </div>
      </div>
    `,
    methods: {
      async submit() {
        this.error = '';

        if (this.form.password !== this.form.confirm) {
          this.error = 'Passwords do not match';
          return;
        }

        this.loading = true;
        try {
          const { data } = await qm.http.post('/auth/register', {
            username: this.form.username,
            password: this.form.password,
            confirm_password: this.form.confirm
          });
          qm.setFlash(data.message || 'Registered successfully, please login', 'success');
          this.$router.push('/login');
        } catch (error) {
          this.error = qm.errorMessage(error);
        } finally {
          this.loading = false;
        }
      }
    }
  };

  const ProfileView = {
    data() {
      return {
        profile: null,
        loading: true,
        form: { current_password: '', new_password: '', confirm_password: '' },
        saving: false,
        error: ''
      };
    },
    mounted() {
      this.load();
    },
    template: `
      <div class="profile-container">
        <div class="profile-card">
          <div v-if="loading" class="spinner-note">Loading profile…</div>
          <template v-else-if="profile">
            <div class="avatar">{{ profile.user.username.charAt(0).toUpperCase() }}</div>
            <h2 v-if="profile.user.role === 'admin'">Admin Profile</h2>
            <h2 v-else>{{ profile.user.username }}</h2>
            <p class="role">{{ profile.user.role === 'admin' ? 'Manage your account' : 'Student Account' }}</p>

            <div class="info-row">
              <span class="label">Username</span>
              <span class="value">{{ profile.user.username }}</span>
            </div>

            <template v-if="profile.user.role === 'student'">
              <div class="info-row">
                <span class="label">Quizzes Attempted</span>
                <span class="value">{{ profile.attempts_count || 0 }}</span>
              </div>
              <div class="info-row">
                <span class="label">Average Score</span>
                <span class="value">{{ profile.avg_score || 0 }}%</span>
              </div>
            </template>
          </template>
        </div>

        <div class="password-card">
          <h2>Change Password</h2>
          <p class="subtitle">Update your account security</p>

          <div v-if="error" class="form-error">{{ error }}</div>

          <form @submit.prevent="changePassword">
            <div class="field">
              <label>Current Password</label>
              <input type="password" v-model="form.current_password" required>
            </div>
            <div class="field">
              <label>New Password</label>
              <input type="password" v-model="form.new_password" required>
            </div>
            <div class="field">
              <label>Confirm Password</label>
              <input type="password" v-model="form.confirm_password" required>
            </div>
            <button class="btn-update" :disabled="saving">
              {{ saving ? 'Updating…' : 'Update Password' }}
            </button>
          </form>
        </div>
      </div>
    `,
    methods: {
      async load() {
        this.loading = true;
        try {
          const { data } = await qm.http.get('/auth/me');
          this.profile = data;
        } catch (error) {
          qm.setFlash(qm.errorMessage(error), 'error');
        } finally {
          this.loading = false;
        }
      },
      async changePassword() {
        this.error = '';
        this.saving = true;
        try {
          const { data } = await qm.http.post('/auth/change-password', this.form);
          qm.setFlash(data.message || 'Password updated successfully', 'success');
          this.form = { current_password: '', new_password: '', confirm_password: '' };
        } catch (error) {
          this.error = qm.errorMessage(error);
        } finally {
          this.saving = false;
        }
      }
    }
  };

  window.AuthViews = { LandingView, LoginView, RegisterView, ProfileView };
})();
