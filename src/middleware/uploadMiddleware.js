const multer = require('multer');
const fs = require('fs');
const path = require('path');

// Configure multer storage
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        // Create a unique folder for this upload session
        const uploadId = Date.now();
        const uploadPath = path.join(__dirname, '../../uploads', String(uploadId));
        
        // Create the directory if it doesn't exist
        if (!fs.existsSync(uploadPath)) {
            fs.mkdirSync(uploadPath, { recursive: true });
        }
        
        // Store the upload path and ID in the request for later use
        req.uploadPath = uploadPath;
        req.uploadId = uploadId;
        
        cb(null, uploadPath);
    },
    filename: function (req, file, cb) {
        // Keep the original filename
        cb(null, file.originalname);
    }
});

// Configure multer with increased limits
const upload = multer({ 
    storage: storage,
    limits: {
        fileSize: 50 * 1024 * 1024, // 50MB per file
        files: 1000 // Allow up to 1000 files per upload
    }
});

module.exports = upload;