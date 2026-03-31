const fs = require('fs');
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

// Read file and convert to base64
async function fileToBase64(filePath, originalName) {
    try {
        const imageBuffer = fs.readFileSync(filePath);
        const imageBase64 = imageBuffer.toString('base64');
        const mimeType = getMimeType(originalName);
        return `data:${mimeType};base64,${imageBase64}`;
    } catch (error) {
        console.error('Error converting file to base64:', error);
        return null;
    }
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

// Create a map of account IDs to image files
function createImageMap(imageFiles) {
    const imageMap = new Map();
    imageFiles.forEach(imageFile => {
        const filename = path.parse(imageFile.originalname).name;
        imageMap.set(filename, imageFile);
    });
    return imageMap;
}

// Match participants with their images
async function matchParticipantsWithImages(participants, imageMap) {
    const matchedParticipants = [];
    
    for (const participant of participants) {
        const accountId = participant["Tài khoản"];
        const imageFile = imageMap.get(accountId);
        
        if (imageFile) {
            const imageData = await fileToBase64(imageFile.path, imageFile.originalname);
            matchedParticipants.push({
                ...participant,
                hasImage: true,
                imageData: imageData,
                imagePath: imageFile.path
            });
        } else {
            matchedParticipants.push({
                ...participant,
                hasImage: false,
                imageData: null
            });
        }
    }
    
    return matchedParticipants;
}

module.exports = {
    findHtmlFile,
    findImageFiles,
    createImageMap,
    matchParticipantsWithImages,
    fileToBase64,
    getMimeType
};