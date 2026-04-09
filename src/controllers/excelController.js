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
        
        if (!worksheet) {
            return res.status(400).json({ error: 'No worksheet found' });
        }
        
        // Find the folder data
        const folderId = req.body.folderId;
        const folderPath = path.join(__dirname, '../../uploads', folderId);
        const metadataPath = path.join(folderPath, 'metadata.json');
        const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf-8'));
        
        // Create SBD → Account ID mapping from HTML
        const sbdToAccountMap = new Map();
        metadata.participants.forEach(participant => {
            const sbd = participant.SBD;
            const accountId = participant['Tài khoản'];
            if (sbd && accountId) {
                sbdToAccountMap.set(String(sbd).trim(), String(accountId).trim());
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
                accountToImagePath.set(String(accountId).trim(), imagePath);
            });
        }
        
        console.log(`Mappings: ${sbdToAccountMap.size} SBD→Account, ${accountToImagePath.size} images`);
        
        // Find the column where SBD is located (look for "SBD" in row 1-5)
        let sbdColumn = 2; // default to column B
        let dataStartRow = 1;
        
        // Search for the header row containing "SBD"
        for (let rowNum = 1; rowNum <= Math.min(worksheet.rowCount, 10); rowNum++) {
            const row = worksheet.getRow(rowNum);
            for (let col = 1; col <= 10; col++) {
                const cell = row.getCell(col);
                const value = cell.value ? String(cell.value).toUpperCase() : '';
                if (value === 'SBD') {
                    sbdColumn = col;
                    dataStartRow = rowNum + 1;
                    console.log(`Found SBD at column ${sbdColumn}, data starts at row ${dataStartRow}`);
                    break;
                }
            }
            if (dataStartRow > 1) break;
        }
        
        // If SBD column not found, default to column 2 and start from row 2
        if (dataStartRow === 1) {
            console.log('SBD column not found, using defaults');
            dataStartRow = 2;
            sbdColumn = 2;
        }
        
        
        const imageColumn = 4; // Column D 
        try {
            worksheet.getColumn(imageColumn).width = 25;
        } catch (e) {
            console.log('Could not set column width');
        }
        
        let newMatches = 0;
        
        // Process rows
        for (let rowNum = dataStartRow; rowNum <= worksheet.rowCount; rowNum++) {
            try {
                const row = worksheet.getRow(rowNum);
                const sbdCell = row.getCell(sbdColumn);
                let excelSBD = sbdCell ? sbdCell.value : null;
                
                if (!excelSBD) continue;
                
                excelSBD = String(excelSBD).trim();
                if (!excelSBD) continue;
                
                const accountId = sbdToAccountMap.get(excelSBD);
                
                if (accountId) {
                    const imagePath = accountToImagePath.get(accountId);
                    
                    if (imagePath && fs.existsSync(imagePath)) {
                        const imageBuffer = fs.readFileSync(imagePath);
                        const imageId = workbook.addImage({
                            buffer: imageBuffer,
                            extension: path.extname(imagePath).substring(1)
                        });
                        
                        // Add image to the HÌNH ẢNH column
                        worksheet.addImage(imageId, {
                            tl: { col: imageColumn - 1, row: rowNum - 1, colOff: 10, rowOff: 5 },
                            ext: { width: 120, height: 100 },
                            editAs: 'absolute'
                        });
                        
                        row.getCell(imageColumn).value = '';
                        row.height = 100;
                        newMatches++;
                    }
                }
            } catch (rowError) {
                console.error(`Error processing row ${rowNum}:`, rowError.message);
                continue;
            }
        }
        
        console.log(`Added ${newMatches} images to Excel`);
        
        // Save and send
        const tempFilePath = path.join(__dirname, '../../uploads', `merged_${Date.now()}.xlsx`);
        await workbook.xlsx.writeFile(tempFilePath);
        
        fs.unlink(excelPath, () => {});
        
        res.download(tempFilePath, 'updated_participants.xlsx', (err) => {
            if (err) console.error('Error sending file:', err);
            setTimeout(() => {
                if (fs.existsSync(tempFilePath)) fs.unlink(tempFilePath, () => {});
            }, 5000);
        });
        
    } catch (error) {
        console.error('Error merging Excel:', error);
        res.status(500).json({ error: 'Error merging Excel: ' + error.message });
    }
}

module.exports = {
    readExcel,
    mergeExcel
};