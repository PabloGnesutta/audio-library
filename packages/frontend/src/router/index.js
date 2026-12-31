import { createRouter, createWebHistory } from 'vue-router';
import store from '@/store';
import AuthController from '@/controller/auth-controller';
import ErrorMixin from '@/plugins/error-mixin';

const routes = [
  {
    path: '/',
    name: 'Home',
    component: () => import('../views/Home.vue'),
    meta: {
      requiresAuth: true,
    },
  },

  {
    path: '/login',
    name: 'Login',
    component: () => import('../views/auth/Login.vue'),
  },

  {
    path: '/verify-email/:token',
    name: 'VerifyEmail',
    component: () => import('../views/auth/VerifyEmail.vue'),
  },
];

const router = createRouter({
  history: createWebHistory('audio-library'), //BASE_URL
  routes,
});

export async function authGuard(to, from, next) {
  if (to.meta.requiresAuth) {
    // No session at all: nothing to verify, the backend could only deny it
    if (!localStorage.getItem('accessToken')) {
      store.commit('auth/doLogout');
      return next({ name: 'Login' });
    }

    try {
      const { data } = await AuthController.verifySession();
      const { user, folders, files } = data;
      store.commit('auth/setUser', user);
      store.commit('tree/refreshTree', { folders, files });
    } catch (_err) {
      // An expired or rejected session just goes to login. Anything else
      // (server error, no connection) is not expected: say what happened.
      if (![401, 403].includes(_err.response?.status)) {
        ErrorMixin.methods.pushToast({ msg: ErrorMixin.methods._formatError(_err) });
      }
      store.commit('auth/doLogout');
      return next({ name: 'Login' });
    }
  }

  next();
}

router.beforeEach(authGuard);

export default router;
