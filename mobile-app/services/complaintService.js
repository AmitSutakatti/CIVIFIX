// services/complaintService.js
//
// All complaint-related API calls.
// Wraps raw Axios responses into clean result objects.

import api, {
  buildComplaintFormData,
  buildComplaintPhotoAnalysisFormData,
} from './api';

export const complaintService = {
  // POST /api/complaints/generate-description
  generateDescription: async ({ category, title, description, additionalInfo }) => {
    const res = await api.post('/complaints/generate-description', {
      category,
      title,
      description,
      additionalInfo,
    });
    return res.data.data.description;
  },

  analyzePhotos: async ({ category, title, description, additionalInfo, images }) => {
    const formData = buildComplaintPhotoAnalysisFormData({
      category,
      title,
      description,
      additionalInfo,
      images,
    });
    const res = await api.post('/complaints/analyze-photos', formData);
    return res.data.data.photos;
  },

  // POST /api/complaints  (multipart/form-data)
  create: async ({
    category,
    title,
    description,
    additionalInfo,
    latitude,
    longitude,
    address,
    images,
  }) => {
    const formData = buildComplaintFormData({
      category,
      title,
      description,
      additionalInfo,
      latitude,
      longitude,
      address,
      images,
    });
    const res = await api.post('/complaints', formData);
    return res.data;
  },

  // GET /api/complaints/my
  getMyComplaints: async () => {
    const res = await api.get('/complaints/my');
    return res.data.data.complaints; // array
  },

  // GET /api/complaints/:id
  getComplaint: async (id) => {
    const res = await api.get(`/complaints/${id}`);
    return res.data.data.complaint;
  },
};
