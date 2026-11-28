/* Vue application shell and router. */
(function () {
  const { createApp } = Vue;
  const { createRouter, createWebHashHistory } = VueRouter;
  const { http, session } = qm;

  const routes = [
    { path: '/', component: AuthViews.LandingView },
    { path: '/login', component: AuthViews.LoginView },
    { path: '/register', component: AuthViews.RegisterView },

    { path: '/home', component: StudentViews.StudentDashboard, meta: { auth: true } },
    { path: '/subjects', component: StudentViews.StudentSubjects, meta: { auth: true } },
    { path: '/subjects/:id', component: StudentViews.SubjectQuizzes, meta: { auth: true } },
    { path: '/quizzes', component: StudentViews.AllQuizzes, meta: { auth: true } },
    {
      path: '/quiz/:id/attempt',
      component: StudentViews.AttemptQuiz,
      meta: { auth: true, student: true, hideNav: true }
    },
    { path: '/attempts/:id', component: StudentViews.AttemptResult, meta: { auth: true } },
    { path: '/results', component: StudentViews.StudentResults, meta: { auth: true } },
    { path: '/profile', component: AuthViews.ProfileView, meta: { auth: true } },

    { path: '/admin', component: AdminViews.AdminDashboard, meta: { auth: true, admin: true } },
    { path: '/admin/subjects', component: AdminViews.AdminSubjects, meta: { auth: true, admin: true } },
    { path: '/admin/quizzes', component: AdminViews.AdminQuizzes, meta: { auth: true, admin: true } },
    {
      path: '/admin/quizzes/:id',
      component: AdminViews.AdminQuizDetail,
      meta: { auth: true, admin: true }
    },
    { path: '/admin/results', component: AdminViews.AdminResults, meta: { auth: true, admin: true } },

    { path: '/:pathMatch(.*)*', redirect: '/' }
  ];

  const router = createRouter({
    history: createWebHashHistory(),
    routes: routes,
    scrollBehavior: function () {
      return { top: 0 };
    }
  });

  router.beforeEach(function (to) {
    const user = session.user;

    if (to.meta.auth && !user) {
      return { path: '/login' };
    }

    if (user && to.meta.admin && user.role !== 'admin') {
      return { path: '/home' };
    }

    if (user && to.meta.student && user.role !== 'student') {
      return { path: '/admin' };
    }

    if (user && !to.meta.auth) {
      return { path: user.role === 'admin' ? '/admin' : '/home' };
    }

    return true;
  });

  const App = {
    data() {
      return { session: session };
    },
    computed: {
      hideNav() {
        return Boolean(this.$route.meta.hideNav);
      }
    },
    template: `
      <div>
        <nav class="navbar" v-if="session.user && !hideNav">
          <div class="nav-left">
            <router-link to="/" class="logo">Quiz Master</router-link>
          </div>

          <div class="nav-center" v-if="session.user.role === 'admin'">
            <router-link to="/admin" :class="{ active: $route.path === '/admin' }">Home</router-link>
            <router-link to="/admin/subjects" :class="{ active: $route.path === '/admin/subjects' }">Subjects</router-link>
            <router-link to="/admin/quizzes" :class="{ active: $route.path.indexOf('/admin/quizzes') === 0 }">Quizzes</router-link>
            <router-link to="/admin/results" :class="{ active: $route.path === '/admin/results' }">Results</router-link>
          </div>

          <div class="nav-center" v-else>
            <router-link to="/home" :class="{ active: $route.path === '/home' }">Home</router-link>
            <router-link to="/subjects" :class="{ active: $route.path.indexOf('/subjects') === 0 }">Subjects</router-link>
            <router-link to="/quizzes" :class="{ active: $route.path === '/quizzes' }">Quizzes</router-link>
            <router-link to="/results" :class="{ active: $route.path === '/results' }">Results</router-link>
          </div>

          <div class="nav-right">
            <div class="profile">
              {{ session.user.username }} ▼
              <div class="dropdown">
                <router-link to="/profile">Profile</router-link>
                <a href="#" @click.prevent="logout">Logout</a>
              </div>
            </div>
          </div>
        </nav>

        <div class="flash-container" v-if="session.flash">
          <div class="flash" :class="session.flashType">
            <button class="close-flash" @click="clearFlash">✕</button>
            {{ session.flash }}
          </div>
        </div>

        <router-view></router-view>
      </div>
    `,
    methods: {
      logout() {
        qm.logout();
        qm.setFlash('Logged out successfully', 'success');
        this.$router.push('/login');
      },
      clearFlash() {
        qm.clearFlash();
      }
    }
  };

  const app = createApp(App);

  app.mixin({
    computed: {
      qm() {
        return qm;
      }
    },
    methods: {
      fmt(value, withTime) {
        return qm.formatDate(value, withTime);
      }
    }
  });

  window.addEventListener('qm:unauthorized', function () {
    if (router.currentRoute.value.path !== '/login') {
      router.push('/login');
    }
  });

  async function boot() {
    // Restore the stored session before the router performs its first
    // navigation, otherwise a refresh on a protected page lands on /login.
    if (localStorage.getItem('qm_token')) {
      try {
        const { data } = await http.get('/auth/me');
        session.user = data.user;
      } catch (error) {
        localStorage.removeItem('qm_token');
        session.user = null;
      }
    }

    app.use(router);
    app.mount('#app');
  }

  boot();
})();
