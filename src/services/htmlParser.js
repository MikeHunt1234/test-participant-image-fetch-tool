const { JSDOM } = require('jsdom');

// Helper function to compare strings ignoring case and accents
function compareTwoStringsIgnoreCase(str1, str2) {
    if (!str1 || !str2) return false;
    return str1.toLowerCase().trim() === str2.toLowerCase().trim();
}

const validParticipantStatus = "ĐÃ NỘP BÀI";

// Parse participant info from an HTML element
function getParticipantInfoFromItem(participantItem) {
    try {
        const participantId = participantItem.querySelector(`span[id*="c-sbd-"]`)?.textContent?.trim() || "";
        const name = participantItem.querySelector(`span[id*="c-n-"]`)?.textContent?.trim() || "";
        const accId = participantItem.querySelector(`span[id*="c-acc-"]`)?.textContent?.trim() || "";
        const status = participantItem.querySelector(`div.padding-b-12 b`)?.textContent?.trim() || "";

        if (!status || !compareTwoStringsIgnoreCase(status, validParticipantStatus)) {
            return null;
        }

        return {
            "SBD": participantId,
            "Họ tên": name,
            "Tài khoản": accId
        };
    } catch (error) {
        console.error('Error parsing participant item:', error);
        return null;
    }
}

// Get all participants from HTML content
function getParticipantsInfoFromContent(htmlContent) {
    try {
        const dom = new JSDOM(htmlContent);
        const document = dom.window.document;
        
        const mngexamDb = document.getElementById('mngexamDb');
        
        if (!mngexamDb) {
            console.error('Could not find element with id "mngexamDb"');
            return [];
        }
        
        const participantItems = mngexamDb.querySelectorAll('li');
        
        if (!participantItems || participantItems.length === 0) {
            console.log('No participant items found');
            return [];
        }
        
        const participants = [...participantItems]
            .map(item => getParticipantInfoFromItem(item))
            .filter(item => item !== null);
        
        console.log(`Found ${participants.length} participants`);
        return participants;
    } catch (error) {
        console.error('Error parsing HTML content:', error);
        return [];
    }
}

module.exports = {
    getParticipantsInfoFromContent,
    validParticipantStatus
};