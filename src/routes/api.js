const express = require('express');
const router = express.Router();
const upload = require('../middleware/uploadMiddleware');
const { handleFolderUpload } = require('../controllers/uploadController');

// Test endpoint
router.get('/test', (req, res) => {
    res.json({ message: 'Server is running!' });
});

// Folder upload endpoint
router.post('/upload-folder', upload.array('files'), handleFolderUpload);

module.exports = router;