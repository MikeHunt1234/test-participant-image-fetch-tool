const fs = require('fs');
const path = require('path');
const { getParticipantsInfoFromContent } = require('../services/htmlParser');
const { 
    findHtmlFile, 
    findImageFiles,
} = require('../services/fileHandler');

async function handleFolderUpload(req, res) {
    try {
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ error: 'No files uploaded' });
        }
        
        const uploadPath = req.uploadPath;
        const folderId = String(req.uploadId);
        console.log(`Files uploaded to: ${uploadPath}`);
        
        // Find the HTML file
        const htmlFile = findHtmlFile(req.files);
        
        if (!htmlFile) {
            return res.status(400).json({ error: 'No HTML file found in the uploaded folder' });
        }
        
        // Read and parse the HTML file
        const htmlContent = fs.readFileSync(htmlFile.path, 'utf-8');
        const participants = getParticipantsInfoFromContent(htmlContent);
        
        if (participants.length === 0) {
            return res.status(400).json({ 
                error: 'No valid participants found in the HTML file' 
            });
        }
        
        // Create images subfolder to store images
        const imagesFolder = path.join(uploadPath, 'images');
        if (!fs.existsSync(imagesFolder)) {
            fs.mkdirSync(imagesFolder, { recursive: true });
        }
        
        // Find and save image files
        const imageFiles = findImageFiles(req.files);
        const imageMap = new Map();
        
        // Copy images to the images folder
        imageFiles.forEach(imageFile => {
            const accountId = path.parse(imageFile.originalname).name;
            const destPath = path.join(imagesFolder, imageFile.originalname);
            fs.copyFileSync(imageFile.path, destPath);
            imageMap.set(accountId, imageFile);
        });
        
        // Match participants with their images (only for summary, not for full base64)
        let participantsWithImages = 0;
        
        for (const participant of participants) {
            const accountId = participant["Tài khoản"];
            const imageFile = imageMap.get(accountId);
            
            if (imageFile) {
                participantsWithImages++;
            }
        }
        
        // Save metadata for later merging
        const metadata = {
            folderId: folderId,
            uploadedAt: new Date().toISOString(),
            participants: participants,
            imageCount: imageFiles.length,
            matchedCount: participantsWithImages
        };
        
        const metadataPath = path.join(uploadPath, 'metadata.json');
        fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));
        
        // Send back minimal response
        res.json({
            success: true,
            folderId: folderId,
            summary: {
                totalParticipants: participants.length,
                participantsWithImages: participantsWithImages,
                participantsWithoutImages: participants.length - participantsWithImages
            }
        });
        
    } catch (error) {
        console.error('Error processing upload:', error);
        res.status(500).json({ error: 'Error processing files: ' + error.message });
    }
}

module.exports = {
    handleFolderUpload
};