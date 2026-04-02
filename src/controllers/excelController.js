const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const ExcelJS = require('exceljs');

// Read and parse Excel file
async function readExcel(req, res) {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No Excel file uploaded' });
        }
        
        const workbook = XLSX.readFile(req.file.path);
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        
        // Get raw data to preserve structure
        const rawData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        
        // Extract header rows (rows 1-4)
        const headerRows = rawData.slice(0, 4);
        
        // Data starts at row 5 (index 4 in zero-based)
        const dataRows = rawData.slice(4);
        
        // Convert data rows to objects
        const data = dataRows
            .filter(row => row && row.length > 0 && row[1]) // Ensure SBD exists
            .map(row => ({
                STT: row[0] || '',
                SBD: row[1] ? String(row[1]).trim() : '',
                'Họ tên': row[2] || '',
                'Hình ảnh': '',
                fullRow: row // Keep original row for rebuilding
            }));
        
        console.log(`Read Excel: Found ${data.length} participants`);
        
        res.json({
            success: true,
            data: data,
            rowCount: data.length,
            columns: ['STT', 'SBD', 'Họ tên', 'Hình ảnh'],
            headerRows: headerRows
        });
        
        // Clean up the uploaded file
        fs.unlink(req.file.path, (err) => {
            if (err) console.error('Error deleting Excel file:', err);
        });
        
    } catch (error) {
        console.error('Error reading Excel:', error);
        res.status(500).json({ error: 'Error reading Excel file: ' + error.message });
    }
}

async function mergeExcel(req, res) {
    try {
        if (!req.files || !req.files['excelFile']) {
            return res.status(400).json({ error: 'No Excel file provided' });
        }
        
        if (!req.body.folderId) {
            return res.status(400).json({ error: 'No folder ID provided' });
        }
        
        // Load the Excel file
        const excelPath = req.files['excelFile'][0].path;
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.readFile(excelPath);
        
        const worksheet = workbook.getWorksheet(1);
        
        // Find the folder data
        const folderId = req.body.folderId;
        const folderPath = path.join(__dirname, '../../uploads', folderId);
        
        const metadataPath = path.join(folderPath, 'metadata.json');
        const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf-8'));
        
        // Create SBD → Account ID mapping
        const sbdToAccountMap = new Map();
        metadata.participants.forEach(participant => {
            const sbd = participant.SBD;
            const accountId = participant['Tài khoản'];
            if (sbd && accountId) {
                sbdToAccountMap.set(sbd, accountId);
            }
        });
        
        // Create Account ID → image path mapping
        const accountToImagePath = new Map();
        const imagesPath = path.join(folderPath, 'images');
        
        if (fs.existsSync(imagesPath)) {
            const imageFiles = fs.readdirSync(imagesPath);
            imageFiles.forEach(imageFile => {
                const accountId = path.parse(imageFile).name;
                const imagePath = path.join(imagesPath, imageFile);
                accountToImagePath.set(accountId, imagePath);
            });
        }
        
        let newMatches = 0;
        
        // Set column D width (in characters)
        worksheet.getColumn(4).width = 25;
        
        // Fixed image dimensions (adjust these values as needed)
        const imageWidth = 150;  // pixels
        const imageHeight = 100; // pixels
        
        // Data starts at row 5
        for (let rowNum = 5; rowNum <= worksheet.rowCount; rowNum++) {
            const row = worksheet.getRow(rowNum);
            const sbdCell = row.getCell(2);
            const excelSBD = sbdCell.value ? String(sbdCell.value).trim() : '';
            
            if (!excelSBD) continue;
            
            const accountId = sbdToAccountMap.get(excelSBD);
            
            if (accountId) {
                const imagePath = accountToImagePath.get(accountId);
                
                if (imagePath && fs.existsSync(imagePath)) {
                    try {
                        const imageBuffer = fs.readFileSync(imagePath);
                        
                        const imageId = workbook.addImage({
                            buffer: imageBuffer,
                            extension: path.extname(imagePath).substring(1)
                        });
                        
                        // Add image to cell D (column 4) with fixed dimensions
                        // Use 'absolute' positioning to prevent stretching
                        worksheet.addImage(imageId, {
                            tl: { col: 3, row: rowNum - 1, colOff: 10, rowOff: 5 },
                            ext: { width: imageWidth, height: imageHeight },
                            editAs: 'absolute'
                        });
                        
                        // Clear cell text (optional: add a small indicator)
                        row.getCell(4).value = '';
                        
                        // Set row height to fit the image
                        // Excel row height in points, approximate conversion: 1 point = 1.33 pixels
                        row.height = Math.max(80, imageHeight / 1.33 + 10);
                        
                        newMatches++;
                        
                    } catch (imgError) {
                        console.error(`Error processing image for ${accountId}:`, imgError);
                    }
                }
            }
        }
        
        // Set header row height
        worksheet.getRow(4).height = 30;
        
        // Save the updated workbook
        const tempFilePath = path.join(__dirname, '../../uploads', `merged_${Date.now()}.xlsx`);
        await workbook.xlsx.writeFile(tempFilePath);
        
        console.log(`Added ${newMatches} images to Excel`);
        
        // Clean up
        fs.unlink(excelPath, () => {});
        
        // Send file
        res.download(tempFilePath, 'updated_participants.xlsx', (err) => {
            if (err) console.error('Error sending file:', err);
            setTimeout(() => {
                if (fs.existsSync(tempFilePath)) fs.unlink(tempFilePath, () => {});
            }, 5000);
        });
        
    } catch (error) {
        console.error('Error merging Excel with images:', error);
        res.status(500).json({ error: 'Error merging Excel: ' + error.message });
    }
}

module.exports = {
    readExcel,
    mergeExcel
};