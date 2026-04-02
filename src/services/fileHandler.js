const path = require('path');

// Get MIME type from filename
function getMimeType(filename) {
    const ext = path.extname(filename).toLowerCase();
    const mimeTypes = {
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.gif': 'image/gif',
        '.webp': 'image/webp'
    };
    return mimeTypes[ext] || 'image/jpeg';
}

// Find HTML file from uploaded files
function findHtmlFile(files) {
    return files.find(file => 
        file.originalname.endsWith('.html') || 
        file.originalname.endsWith('.htm')
    );
}

// Find image files from uploaded files
function findImageFiles(files) {
    const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
    return files.filter(file => 
        imageExtensions.some(ext => file.originalname.toLowerCase().endsWith(ext))
    );
}

module.exports = {
    findHtmlFile,
    findImageFiles,
    getMimeType
};