import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

const SAVED_LETTERS_KEY = 'civicfix.savedComplaintLetters.v1';
const LETTER_DIRECTORY = 'complaint-letters';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatText(value) {
  return escapeHtml(value).replace(/\r?\n/g, '<br/>');
}

async function readSavedLetters() {
  const stored = await AsyncStorage.getItem(SAVED_LETTERS_KEY);
  if (!stored) return [];

  const letters = JSON.parse(stored);
  if (!Array.isArray(letters)) {
    throw new Error('Saved complaint letter data is invalid.');
  }
  return letters;
}

function createLetterHtml({ complaint, user, categoryLabel }) {
  const userName = user?.name?.trim() || 'Citizen';
  const title = complaint.title?.trim() || categoryLabel;
  const complaintId = String(complaint._id || complaint.id);
  const address = complaint.location?.address?.trim();
  const latitude = complaint.location?.latitude;
  const longitude = complaint.location?.longitude;
  const hasCoordinates = latitude != null && longitude != null;
  const complaintDate = complaint.createdAt
    ? new Date(complaint.createdAt).toLocaleDateString('en-IN')
    : 'Not available';

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      body { font-family: Arial, sans-serif; color: #1f2937; font-size: 12pt; line-height: 1.65; padding: 32px; }
      .date { text-align: right; }
      .subject { font-weight: bold; margin-top: 24px; }
      .details { margin: 20px 0; padding: 12px 16px; background: #f3f4f6; }
      .details p { margin: 4px 0; }
      .description { white-space: normal; }
    </style>
  </head>
  <body>
    <p class="date">${escapeHtml(new Date().toLocaleDateString('en-IN'))}</p>
    <p>
      To,<br/>
      The Municipal Officer<br/>
      Municipal Office
    </p>
    <p class="subject">Subject: Request for attention to ${escapeHtml(categoryLabel)} - ${escapeHtml(title)}</p>
    <p>Respected Municipal Officer,</p>
    <p>
      I, ${escapeHtml(userName)}, am writing to bring the following civic issue to your attention.
      I request the Municipal Office to review the complaint and take appropriate action.
    </p>
    <div class="details">
      <p><strong>Complaint ID:</strong> ${escapeHtml(complaintId)}</p>
      <p><strong>Category:</strong> ${escapeHtml(categoryLabel)}</p>
      <p><strong>Title:</strong> ${escapeHtml(title)}</p>
      <p><strong>Location:</strong> ${escapeHtml(address || 'Not provided')}</p>
      ${hasCoordinates ? `<p><strong>Coordinates:</strong> ${escapeHtml(latitude)}, ${escapeHtml(longitude)}</p>` : ''}
      <p><strong>Reported on:</strong> ${escapeHtml(complaintDate)}</p>
    </div>
    <p><strong>Issue details:</strong></p>
    <p class="description">${formatText(complaint.description || 'No description provided.')}</p>
    ${complaint.additionalInfo ? `<p><strong>Additional information:</strong><br/>${formatText(complaint.additionalInfo)}</p>` : ''}
    <p>Thank you for your attention to this matter.</p>
    <p>
      Yours sincerely,<br/>
      ${escapeHtml(userName)}
    </p>
  </body>
</html>`;
}

export async function saveComplaintLetterPdf({ complaint, user, categoryLabel }) {
  const complaintId = String(complaint?._id || complaint?.id || '');
  if (!complaintId) {
    throw new Error('A complaint ID is required to generate the letter.');
  }

  const { base64 } = await Print.printToFileAsync({
    html: createLetterHtml({ complaint, user, categoryLabel }),
    base64: true,
  });
  if (!base64) {
    throw new Error('PDF generation did not return file data.');
  }

  const directory = new Directory(Paths.document, LETTER_DIRECTORY);
  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
  }

  const fileName = `CivicFix_Complaint_${complaintId.replace(/[^a-zA-Z0-9_-]/g, '_')}_${Date.now()}.pdf`;
  const destination = new File(directory, fileName);
  destination.create();
  await destination.write(base64, { encoding: 'base64' });

  const entry = {
    complaintId,
    fileName,
    uri: destination.uri,
    createdAt: new Date().toISOString(),
  };
  const savedLetters = await readSavedLetters();
  await AsyncStorage.setItem(
    SAVED_LETTERS_KEY,
    JSON.stringify([entry, ...savedLetters.filter((letter) => letter.complaintId !== complaintId)]),
  );
  return entry;
}

export async function getSavedComplaintLetter(complaintId) {
  const savedLetters = await readSavedLetters();
  const entry = savedLetters.find((letter) => letter.complaintId === String(complaintId));
  if (!entry) return null;

  if (!new File(entry.uri).exists) {
    await AsyncStorage.setItem(
      SAVED_LETTERS_KEY,
      JSON.stringify(savedLetters.filter((letter) => letter !== entry)),
    );
    return null;
  }
  return entry;
}

export async function shareComplaintLetter(uri) {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device.');
  }
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: 'Share complaint letter',
  });
}
