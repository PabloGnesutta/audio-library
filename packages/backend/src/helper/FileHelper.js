const File = require('../model/File');

class FileHelper {
  static findOneAndDelete(owner, fileName) {
    return File.findOneAndDelete({ owner, name: fileName });
  }

  static getFileById(id) {
    return File.findById(id);
  }

  static getUserFiles(owner) {
    return File.find({ owner });
  }

  static getUserFilesByFolderId(owner, folderId) {
    return File.find({ owner, folderId });
  }

  static searchByName(owner, query) {
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return File.find({ owner, name: { $regex: escaped, $options: 'i' } }).sort({ name: 'asc' });
  }

  static getUserFileById(owner, _id) {
    return File.findOne({ owner, _id });
  }

  static countUserFilesByIds(owner, ids) {
    return File.countDocuments({ owner, _id: { $in: ids } });
  }

  static removeTagsFromUserFiles(owner, ids, tags) {
    return File.updateMany(
      { owner, _id: { $in: ids } },
      { $pullAll: { tags }, $set: { lastInteraction: new Date() } }
    );
  }

  static saveFile(file) {
    return file.save();
  }

  static touchInteraction(fileId) {
    return File.updateOne({ _id: fileId }, { lastInteraction: new Date() });
  }
}

module.exports = FileHelper;