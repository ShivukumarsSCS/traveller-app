import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { API_BASE_URL } from '../../constants/api';
import { router } from 'expo-router';

export default function ProfileScreen() {
  const { user, token, refreshProfile, logout } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // sync local state when user changes
    if (user) {
      setName(user.name);
      setPhone(user.phone || '');
    }
  }, [user]);

  const onSave = async () => {
    if (!token) return;
    try {
      setSaving(true);
      const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name, phone }),
      });

      const json = await res.json();
      if (!res.ok) {
        Alert.alert('Error', json.message || 'Failed to update profile');
        return;
      }

      await refreshProfile();
      Alert.alert('Saved', 'Profile updated');
    } catch (e) {
      console.log('Profile update error', e);
      Alert.alert('Error', 'Something went wrong');
    } finally {
      setSaving(false);
    }
  };

  const onLogout = async () => {
    await logout();
    router.replace('/(auth)/login' as any);
    // When auth state is null, your routing logic should send user to login/register
  };

  if (!user) {
    return (
      <View style={styles.center}>
        <Text>You are not logged in.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Profile</Text>

      <Text style={styles.label}>Email</Text>
      <Text style={styles.readonly}>{user.email}</Text>

      <Text style={styles.label}>Name</Text>
      <TextInput style={styles.input} value={name} onChangeText={setName} />

      <Text style={styles.label}>Phone</Text>
      <TextInput
        style={styles.input}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
      />

      <TouchableOpacity style={styles.saveButton} onPress={onSave} disabled={saving}>
        <Text style={styles.saveText}>{saving ? 'Saving...' : 'Save changes'}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.logoutButton} onPress={onLogout}>
        <Text style={styles.logoutText}>Log out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 40, paddingHorizontal: 16, backgroundColor: '#F5F7FB' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 16 },
  label: { marginTop: 12, marginBottom: 4, fontWeight: '500' },
  readonly: {
    backgroundColor: '#E5E7EB',
    padding: 10,
    borderRadius: 10,
  },
  input: {
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  saveButton: {
    marginTop: 24,
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#2563EB',
  },
  saveText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  logoutButton: {
    marginTop: 16,
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#EF4444',
  },
  logoutText: { color: '#fff', fontWeight: '600', fontSize: 16 },
});
