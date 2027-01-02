const API_URL = "https://courtly-papayawhip-coyote-22.hostingersite.com";

// Get auth token from localStorage
const getAuthHeader = () => {
  const token = sessionStorage.getItem('admin_token');
  if (token) {
    return { 'Authorization': `Bearer ${token}` };
  }
  return {};
};

// Create order
export const createOrder = async (orderData) => {
  try {
    const response = await fetch(`${API_URL}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader()
      },
      credentials: 'include',
      body: JSON.stringify(orderData)
    });

    const data = await response.json();
    return data;
  } catch (error) {
    return { success: false, message: error.message };
  }
};

// Get all orders
export const getAllOrders = async (params = {}) => {
  try {
    const queryString = new URLSearchParams(params).toString();
    const url = `${API_URL}/api/orders${queryString ? `?${queryString}` : ''}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        ...getAuthHeader()
      },
      credentials: 'include'
    });

    const data = await response.json();
    return data;
  } catch (error) {
    return { success: false, message: error.message };
  }
};

// Get order by ID
export const getOrderById = async (id) => {
  try {
    const response = await fetch(`${API_URL}/api/orders/${id}`, {
      method: 'GET',
      headers: {
        ...getAuthHeader()
      },
      credentials: 'include'
    });

    const data = await response.json();
    return data;
  } catch (error) {
    return { success: false, message: error.message };
  }
};

// Update order status
export const updateOrderStatus = async (id, status) => {
  try {
    const response = await fetch(`${API_URL}/api/orders/${id}/status`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader()
      },
      credentials: 'include',
      body: JSON.stringify({ status })
    });

    const data = await response.json();
    return data;
  } catch (error) {
    return { success: false, message: error.message };
  }
};

// Delete order
export const deleteOrder = async (id) => {
  try {
    const response = await fetch(`${API_URL}/api/orders/${id}`, {
      method: 'DELETE',
      headers: {
        ...getAuthHeader()
      },
      credentials: 'include'
    });

    const data = await response.json();
    return data;
  } catch (error) {
    return { success: false, message: error.message };
  }
};

// Link, change or remove the supplier of an order (supplier: id or '' to unlink)
export const updateOrderSupplier = async (id, supplier, supplierDetails = {}) => {
  try {
    const response = await fetch(`${API_URL}/api/orders/${id}/supplier`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader()
      },
      credentials: 'include',
      body: JSON.stringify({ supplier: supplier || '', supplierDetails })
    });
    return await response.json();
  } catch (error) {
    return { success: false, message: error.message };
  }
};
