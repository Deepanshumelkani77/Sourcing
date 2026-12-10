const API_URL = import.meta.env.VITE_API_URL;

const authHeaders = () => {
  const token = localStorage.getItem('auth_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

// Submit a product sample request (approved customer accounts only)
export const submitSampleRequest = async (payload) => {
  try {
    const response = await fetch(`${API_URL}/api/sample-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok && data.success === undefined) {
      return { success: false, message: `Request failed (${response.status})` };
    }
    return data;
  } catch (error) {
    return { success: false, message: error.message };
  }
};

// The signed-in customer's own sample requests
export const getMySampleRequests = async () => {
  try {
    const response = await fetch(`${API_URL}/api/sample-requests/mine`, {
      headers: authHeaders(),
      credentials: 'include',
    });
    return await response.json();
  } catch (error) {
    return { success: false, message: error.message };
  }
};
