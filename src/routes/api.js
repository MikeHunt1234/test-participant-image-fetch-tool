const express = require('express');
const router = express.Router();
const upload = require('../middleware/uploadMiddleware');
const { handleFolderUpload } = require('../controllers/uploadController');
const { readExcel, mergeExcel } = require('../controllers/excelController');

// Test endpoint
router.get('/test', (req, res) => {
    res.json({ message: 'Server is running!' });
});

// Folder upload endpoints
router.post('/upload-folder', upload.array('files'), handleFolderUpload);

// Excel endpoints
router.post('/read-excel', upload.single('excelFile'), readExcel);
router.post('/merge-excel', upload.fields([
    { name: 'excelFile', maxCount: 1 },
    { name: 'folderId', maxCount: 1 }
]), mergeExcel);

module.exports = router;