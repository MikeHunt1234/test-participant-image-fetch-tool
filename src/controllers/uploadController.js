const fs = require('fs');
const path = require('path');
const { getParticipantsInfoFromContent } = require('../services/htmlParser');
const { 
    findHtmlFile, 
    findImageFiles, 
    createImageMap, 
    matchParticipantsWithImages 
} = require('../services/fileHandler');

async function handleFolderUpload(req, res) {
    try {
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ error: 'No files uploaded' });
        }
        
        const uploadPath = req.uploadPath;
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
                error: 'No valid participants found in the HTML file. Make sure participants have status "Đã hoàn thành"' 
            });
        }
        
        // Find image files
        const imageFiles = findImageFiles(req.files);
        
        // Create a map of account IDs to image files
        const imageMap = createImageMap(imageFiles);
        
        // Match participants with their images
        const participantsWithImages = await matchParticipantsWithImages(participants, imageMap);
        
        // Send back the parsed data
        res.json({
            success: true,
            uploadId: req.uploadId,
            participants: participantsWithImages,
            summary: {
                totalParticipants: participants.length,
                participantsWithImages: participantsWithImages.filter(p => p.hasImage).length,
                participantsWithoutImages: participantsWithImages.filter(p => !p.hasImage).length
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