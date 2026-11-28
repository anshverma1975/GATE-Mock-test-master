/* Shared API client, session state and formatting helpers. */
(function () {
  const TOKEN_KEY = 'qm_token';

  const session = Vue.reactive({
    user: null,
    flash: '',
    flashType: 'success'
  });

  const http = axios.create({
    baseURL: '/api',
    timeout: 20000
  });

  http.interceptors.request.use(function (config) {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = 'Bearer ' + token;
    }
    return config;
  });

  http.interceptors.response.use(
    function (response) {
      return response;
    },
    function (error) {
      const status = error && error.response ? error.response.status : 0;
      const url = (error && error.config && error.config.url) || '';
      const isLoginAttempt = url.indexOf('/auth/login') !== -1 || url.indexOf('/auth/register') !== -1;
      if (status === 401 && !isLoginAttempt && localStorage.getItem(TOKEN_KEY)) {
        localStorage.removeItem(TOKEN_KEY);
        session.user = null;
        setFlash('Your session expired. Please login again.', 'error');
        window.dispatchEvent(new Event('qm:unauthorized'));
      }
      return Promise.reject(error);
    }
  );

  let flashTimer = null;

  function setFlash(message, type) {
    session.flash = message || '';
    session.flashType = type || 'success';
    if (flashTimer) {
      clearTimeout(flashTimer);
    }
    if (message) {
      flashTimer = setTimeout(function () {
        session.flash = '';
      }, 5000);
    }
  }

  function clearFlash() {
    session.flash = '';
  }

  function errorMessage(error, fallback) {
    if (error && error.response && error.response.data && error.response.data.error) {
      return error.response.data.error;
    }
    if (error && error.message) {
      return error.message;
    }
    return fallback || 'Something went wrong. Please try again.';
  }

  function setAuth(data) {
    localStorage.setItem(TOKEN_KEY, data.token);
    session.user = data.user;
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    session.user = null;
  }

  function formatDate(value, withTime) {
    if (!value) {
      return '—';
    }
    const date = new Date(value);
    if (isNaN(date.getTime())) {
      return value;
    }
    const options = withTime
      ? { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }
      : { day: '2-digit', month: 'short', year: 'numeric' };
    return date.toLocaleDateString('en-GB', options);
  }

  function percentageClass(value) {
    if (value >= 70) {
      return 'good';
    }
    if (value >= 40) {
      return 'avg';
    }
    return 'bad';
  }

  function scoreTone(value) {
    if (value >= 75) {
      return 'high';
    }
    if (value >= 40) {
      return 'mid';
    }
    return 'low';
  }

  window.qm = {
    session: session,
    http: http,
    setFlash: setFlash,
    clearFlash: clearFlash,
    errorMessage: errorMessage,
    setAuth: setAuth,
    logout: logout,
    formatDate: formatDate,
    percentageClass: percentageClass,
    scoreTone: scoreTone
  };
})();
