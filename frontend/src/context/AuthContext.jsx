import React, { createContext, useState, useEffect, useContext } from 'react';
import api from '../services/api';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const isAuthenticated = Boolean(user);

  const loadUser = async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      api.defaults.headers.common['x-auth-token'] = token;
      const res = await api.get('/auth/user');
      setUser(res.data);
    } catch (err) {
      localStorage.removeItem('token');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUser();
  }, []);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    localStorage.setItem('token', res.data.token);
    api.defaults.headers.common['x-auth-token'] = res.data.token;
    await loadUser();
  };

  const register = async (name, email, password, details = {}) => {
    const res = await api.post('/auth/register', { ...details, name, email, password });
    localStorage.setItem('token', res.data.token);
    api.defaults.headers.common['x-auth-token'] = res.data.token;
    await loadUser();
  };

  const logout = () => {
    localStorage.removeItem('token');
    delete api.defaults.headers.common['x-auth-token'];
    setUser(null);
  };

  const updatePreferences = async (prefs) => {
    const res = await api.put('/auth/preferences', prefs);
    const updatedPrefs = res.data || prefs;
    setUser((prev) => (prev ? { ...prev, preferences: updatedPrefs } : prev));
    return updatedPrefs;
  };

  const updateProfile = async (profile) => {
    const res = await api.put('/auth/profile', profile);
    setUser(res.data);
    return res.data;
  };

  const updateInterviewerProfile = async (profile) => {
    const res = await api.put('/auth/interviewer-profile', profile);
    setUser(res.data);
    return res.data;
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, isAuthenticated, login, register, logout, updatePreferences, updateProfile, updateInterviewerProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
};
