import { getFileSortOrder, setFileSortOrder } from '@/helpers/preferences';
import { sortFiles } from '@/helpers/sort-files';

function refreshTree(state, { folders, files }) {
  state.arbol = [];
  state.folders = folders;

  // `files` is omitted when bootstrapping a session -- folders are shown
  // right away and each one's files are fetched lazily as it's opened
  // (see `setFolderFiles`). When `files` is provided (e.g. after moving a
  // file or editing its tags) every folder is populated up front, same as
  // before.
  if (files) {
    const sortedFiles = sortFiles(files, state.sortOrder);

    state.folders.forEach((folder) => {
      const treeFiles = sortedFiles.filter((file) => {
        return file.folderId == folder.id;
      });
      state.arbol.push({ folder, files: treeFiles, loaded: true });
    });
  } else {
    state.folders.forEach((folder) => {
      state.arbol.push({ folder, files: [], loaded: false });
    });
  }
  state.currentFolder = state.folders[0];
}

export default {
  namespaced: true,

  state: {
    arbol: [],
    folders: null,
    currentFolder: null,
    sortOrder: getFileSortOrder(),
  },

  getters: {
    arbol: (state) => state.arbol,
    folders: (state) => state.folders,
    currentFolder: (state) => state.currentFolder,
    sortOrder: (state) => state.sortOrder,
    allTags: (state) => {
      const tags = new Set();
      state.arbol.forEach((item) => {
        item.files.forEach((file) => {
          (file.tags || []).forEach((tag) => tags.add(tag));
        });
      });
      return [...tags].sort();
    },
  },

  mutations: {
    refreshTree: (state, { folders, files }) => {
      refreshTree(state, { folders, files });
    },

    addFolderToTree: (state, folder) => {
      //todo: insert sorted
      state.folders.push(folder);
      state.arbol.push({ folder, files: [], loaded: true });
    },
    updateFolderInTree: (state, { treeIndex, properties }) => {
      const treeFolder = state.arbol[treeIndex].folder;
      const folder = state.folders.find(folder => folder.id == treeFolder.id);
      for (const key in properties) {
        folder[key] = properties[key];
        treeFolder[key] = properties[key];
      }
    },
    removeFolderFromTree: (state, treeIndex) => {
      state.arbol.splice(treeIndex, 1);
    },

    addFileToTree: (state, { treeIndex, file }) => {
      const item = state.arbol[treeIndex];
      item.files = sortFiles([...item.files, file], state.sortOrder);
    },
    setFolderFiles: (state, { treeIndex, files }) => {
      state.arbol[treeIndex].files = sortFiles(files, state.sortOrder);
      state.arbol[treeIndex].loaded = true;
    },
    updateFileCurrentTimeInTree: (state, { treeIndex, fileIndex, currentTime }) => {
      const file = state.arbol[treeIndex].files[fileIndex];
      file.metaData.currentTime = currentTime;
    },
    removeFileFromTree: (state, { treeIndex, fileIndex }) => {
      state.arbol[treeIndex].files.splice(fileIndex, 1);
    },

    setCurrentFolder: (state, payload) => {
      state.currentFolder = payload;
    },

    // The files are re-sorted in the store itself, not just where they are
    // displayed, so that every fileIndex (player's previous/next, mutations
    // above) refers to the order on screen.
    setSortOrder: (state, sortOrder) => {
      state.sortOrder = sortOrder;
      setFileSortOrder(sortOrder);
      state.arbol.forEach((item) => {
        item.files = sortFiles(item.files, sortOrder);
      });
    },
  },
};
