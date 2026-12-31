<template>
  <div>
    <ModalBox
      v-if="creatingFolder"
      title="New folder"
      evitar-cierre="true"
      @cerrarModal="resetState"
    >
      <form class="flex flex-col">
        <label class="base-label" for="new-folder-name">Folder name</label>
        <input id="new-folder-name" ref="inputCreateFolder" v-model="folderName" type="text" />
        <button class="btn btn-primary" @click.prevent="addFolder">
          Create folder
        </button>
      </form>
    </ModalBox>
  </div>
</template>

<script>
import { mapMutations } from 'vuex';
import ErrorMixin from '@/plugins/error-mixin';
import UserController from '@/controller/user-controller';
import ModalBox from '@/components/shared/modal/ModalBox';

export default {
  name: 'AddFolder',
  mixins: [ErrorMixin],
  components: { ModalBox },

  data() {
    return {
      folderName: '',
      creatingFolder: false,
    };
  },

  methods: {
    ...mapMutations({
      addFolderToTree: 'tree/addFolderToTree',
    }),

    prompt() {
      this.creatingFolder = true;
      this.$nextTick(() => {
        this.$refs.inputCreateFolder.focus();
      });
    },

    addFolder() {
      if (!this.folderName) return;
      UserController.createFolder(this.folderName)
        .then((res) => {
          this.folderName = '';
          this.addFolderToTree(res.data);
        })
        .catch((_err) => {
          this.toastError(_err);
        })
        .finally(() => {
          this.resetState();
        });
    },

    resetState() {
      this.folderName = '';
      this.creatingFolder = false;
    },
  },
};
</script>

<style lang="scss" scoped>
.btn {
  margin-top: var(--space-4);
}
</style>
