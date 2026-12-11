import {
  COMPLAINT_CATEGORY_VALUES,
  getComplaintCategoryLabel,
} from '../constants/complaintCategories.js';

const DESCRIPTION_FIELDS = [
  ['title', 100, 'Title'],
  ['description', 1000, 'Description'],
  ['additionalInfo', 300, 'Additional information'],
];

export function normalizeComplaintDescriptionInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Provide complaint details to draft a description.' };
  }

  if (!COMPLAINT_CATEGORY_VALUES.includes(body.category)) {
    return { error: 'Choose a supported complaint category.' };
  }

  const details = {};
  for (const [field, maxLength, label] of DESCRIPTION_FIELDS) {
    const value = body[field] ?? '';
    if (typeof value !== 'string') {
      return { error: `${label} must be text.` };
    }

    details[field] = value.trim();
    if (details[field].length > maxLength) {
      return { error: `${label} must be ${maxLength} characters or fewer.` };
    }
  }

  if (!details.title && !details.description && !details.additionalInfo) {
    return {
      error: 'Add a short observation in the title or additional information before drafting.',
    };
  }

  return {
    value: {
      category: getComplaintCategoryLabel(body.category),
      ...details,
    },
  };
}
