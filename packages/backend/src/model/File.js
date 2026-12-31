const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const FileSchema = new Schema({
  name: String,
  type: String,
  size: Number,
  key: String,
  duration: Number,

  owner: {
    type: Schema.Types.ObjectId,
    ref: 'User'
  },
  folderId: Number,
  metaData: Object,
  tags: { type: [String], default: [] },
  completed: { type: Boolean, default: false },

  lastInteraction: Date
});

FileSchema.post('deleteOne', { document: true, query: false }, async function (doc) {
  await this.model('Bookmark').deleteMany({ owner: doc.owner, file: doc._id });
});

FileSchema.post('deleteOne', { document: true, query: false }, async function (doc) {
  await this.model('Share').deleteMany({ fileId: doc._id });
});

module.exports = mongoose.model('File', FileSchema);