<template>
  <div class="verify-email">
    <div class="content">
      <template v-if="loading">
        <h1>Verifying your email address</h1>
        <p>This only takes a moment.</p>
        <div class="flex justify-center">
          <Spinner radius="48" thickness="4" />
        </div>
      </template>
      <template v-else-if="status === 'success'">
        <h1>Your email is verified</h1>
        <p>You can log in to your account now.</p>
        <button class="btn btn-primary" @click="goToLogin">Go to login</button>
        <p class="countdown">Taking you there in {{ time }} seconds</p>
      </template>
      <template v-else-if="status === 'error'">
        <h1>We couldn't verify your email</h1>
        <p>Please try again later.</p>
      </template>
    </div>
  </div>
</template>

<script>
import ErrorMixin from '@/plugins/error-mixin';
import AuthController from '@/controller/auth-controller';

export default {
  name: 'VerifyEmail',
  mixins: [ErrorMixin],

  data() {
    return {
      loading: true,
      status: '',
      time: 5,
    };
  },

  mounted() {
    this.verifyEmail();
  },

  methods: {
    async verifyEmail() {
      this.loading = true;
      AuthController.verifyEmail(this.$route.params.token)
        .then((res) => {
          this.status = 'success';
          localStorage.setItem('email', res.data.email);
          this.startInterval();
        })
        .catch((_err) => {
          this.status = 'error';
          this.toastError(_err);
        })
        .finally(() => {
          this.loading = false;
        });
    },

    startInterval() {
      const interval = setInterval(() => {
        if (this.time > 0) {
          this.time--;
        } else {
          this.goToLogin();
          clearInterval(interval);
        }
      }, 1000);
    },
    goToLogin() {
      this.$router.push({ name: 'Login' });
    },
  },
};
</script>

<style lang="scss" scoped>
.verify-email {
  display: flex;
  height: 100%;
  padding: var(--space-4);
}

.content {
  width: 100%;
  max-width: 440px;
  margin: auto;
  padding: var(--space-5) var(--space-4);
  text-align: center;
  background: var(--surface-1);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
}

h1 {
  margin-bottom: var(--space-2);
  font-size: var(--text-lg);
  font-weight: 600;
}

p {
  color: var(--text-muted);
}

.spinner,
.btn {
  margin-top: var(--space-4);
}

.countdown {
  margin-top: var(--space-3);
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
}
</style>
