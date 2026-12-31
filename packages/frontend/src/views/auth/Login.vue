<template>
  <div class="login">
    <div v-if="showLogin" class="form-container">
      <div class="heading">
        <h1>Welcome!</h1>
        <p>Log in to your library</p>
      </div>

      <form>
        <label for="login-email">Email</label>
        <input
          id="login-email"
          ref="loginEmail"
          v-model="loginEmail"
          :disabled="loading"
          type="email"
          name="email"
          placeholder="example@mail.com"
        />
        <label for="login-password">Password</label>
        <input
          id="login-password"
          ref="loginPassword"
          v-model="loginPassword"
          :disabled="loading"
          type="password"
          name="password"
        />
        <button
          class="btn btn-primary"
          :disabled="loading"
          @click.prevent="login"
        >
          Log in
        </button>
      </form>
      <button type="button" class="switch-form" @click="switchForm">
        Don't have an account yet? <span>Create one!</span>
      </button>
    </div>

    <div v-else class="form-container">
      <div class="heading">
        <h1>Create an account</h1>
        <p>Your audio files and notes, on every device</p>
      </div>
      <form>
        <label for="signup-email">Email</label>
        <input
          id="signup-email"
          ref="signupEmail"
          v-model="signupEmail"
          :disabled="loading"
          type="text"
          name="email"
          placeholder="example@mail.com"
        />
        <label for="signup-password">Password</label>
        <input
          id="signup-password"
          ref="signupPassword"
          v-model="signupPassword"
          :disabled="loading"
          type="password"
          name="password"
        />
        <button
          class="btn btn-primary"
          :disabled="loading"
          @click.prevent="signup"
        >
          Sign up
        </button>
      </form>
      <button type="button" class="switch-form" @click="switchForm">
        Already have an account? <span>Log in!</span>
      </button>
    </div>
  </div>
</template>

<script>
import { mapMutations } from 'vuex';
import ErrorMixin from '@/plugins/error-mixin';
import AuthController from '@/controller/auth-controller';

export default {
  name: 'Login',
  mixins: [ErrorMixin],

  data() {
    return {
      loading: false,
      signupEmail: '',
      signupPassword: '',
      loginEmail: '',
      loginPassword: '',
      showLogin: true,
    };
  },

  mounted() {
    this.focusLogin();
  },

  methods: {
    ...mapMutations({
      setUser: 'auth/setUser',
      setAccessToken: 'auth/setAccessToken',
      setRefreshToken: 'auth/setRefreshToken',
      refreshTree: 'tree/refreshTree',
    }),

    // TODO: field validation

    async signup() {
      if (!this.signupEmail || !this.signupPassword) return;

      this.loading = true;
      AuthController.signup(this.signupEmail, this.signupPassword)
        .then((res) => {
          this.pushToast({
            msg: 'Account successfully created, check your email inbox',
            success: true,
          });
        })
        .catch((_err) => {
          this.toastError(_err);
        })
        .finally(() => {
          this.loading = false;
        });
    },

    async login() {
      if (!this.loginEmail || !this.loginPassword) return;

      this.loading = true;
      AuthController.login(this.loginEmail, this.loginPassword)
        .then((res) => {
          const { user, folders, files } = res.data;
          this.setUser(user);
          this.refreshTree({ folders, files });
          localStorage.setItem('email', res.data.user.email);
          this.setAccessToken(res.data.accessToken);
          this.setRefreshToken(res.data.refreshToken);
          this.$router.push({
            path: '/',
          });
        })
        .catch((_err) => {
          console.error(_err);
          this.toastError(_err);
        })
        .finally(() => {
          this.loading = false;
        });
    },

    switchForm() {
      this.showLogin = !this.showLogin;
      if (this.showLogin) {
        this.focusLogin();
      } else {
        this.$nextTick(() => {
          this.$refs.signupEmail.select();
          this.$refs.signupEmail.focus();
        });
      }
    },

    focusLogin() {
      this.$nextTick(() => {
        if (localStorage.getItem('email')) {
          this.loginEmail = localStorage.getItem('email');
          this.$refs.loginPassword.select();
          this.$refs.loginPassword.focus();
        } else {
          this.$refs.loginEmail.select();
          this.$refs.loginEmail.focus();
        }
      });
    },
  },
};
</script>

<style lang="scss" scoped>
.login {
  display: flex;
  height: 100%;
  padding: var(--space-4);
  overflow-y: auto;
}

.form-container {
  width: 100%;
  max-width: 380px;
  margin: auto;
}

.heading {
  margin-bottom: var(--space-5);
  h1 {
    font-size: var(--text-xl);
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  p {
    margin-top: var(--space-1);
    color: var(--text-muted);
  }
}

form {
  display: flex;
  flex-direction: column;
  label {
    margin-bottom: var(--space-2);
    font-size: var(--text-sm);
    font-weight: 500;
    color: var(--text-muted);
  }
  input {
    margin-bottom: var(--space-3);
  }
  .btn {
    margin-top: var(--space-2);
  }
}

.switch-form {
  display: block;
  width: 100%;
  min-height: var(--tap);
  margin-top: var(--space-3);
  font-size: var(--text-sm);
  color: var(--text-muted);
  background: transparent;
  border: none;
  cursor: pointer;
  span {
    font-weight: 600;
    color: var(--accent);
  }
  &:hover span {
    text-decoration: underline;
  }
}
</style>
