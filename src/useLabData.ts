import { useState, useEffect, useCallback } from 'react';
import { LabWebsiteData } from './types';
import { DEFAULT_LAB_DATA } from './defaultData';
import type { Session } from '@supabase/supabase-js';
import { supabase, OWNER_EMAIL } from './supabase';


const mergeWithDefaults = (parsed: any): LabWebsiteData => ({
  ...DEFAULT_LAB_DATA,
  ...parsed,
  business: { ...DEFAULT_LAB_DATA.business, ...(parsed.business || {}) },
  hero: { ...DEFAULT_LAB_DATA.hero, ...(parsed.hero || {}) },
  about: { ...DEFAULT_LAB_DATA.about, ...(parsed.about || {}) },
  services: Array.isArray(parsed.services) && parsed.services.length > 0 ? parsed.services : DEFAULT_LAB_DATA.services,
  gallery: Array.isArray(parsed.gallery) && parsed.gallery.length > 0 ? parsed.gallery : DEFAULT_LAB_DATA.gallery,
});

const stripLegacy = (d: LabWebsiteData): LabWebsiteData => {
  const { adminPassword, ...rest } = d as any;
  return rest;
};

export function useLabData() {
  const [data, setData] = useState<LabWebsiteData>(DEFAULT_LAB_DATA);
  const [session, setSession] = useState<Session | null>(null);
  const [isRecovery, setIsRecovery] = useState(false);
  const [isSavedNotice, setIsSavedNotice] = useState<boolean>(false);

  // Load live content from the database (falls back to built-in defaults)
  useEffect(() => {
    supabase
      .from('site_content')
      .select('data')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data: row, error }) => {
        if (error) console.warn('Could not load live content, using defaults:', error.message);
        else if (row?.data) setData(mergeWithDefaults(row.data));
      });
  }, []);

  // Track login session
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'PASSWORD_RECOVERY') setIsRecovery(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const isAdminLoggedIn = !!session && session.user.email?.toLowerCase() === OWNER_EMAIL;

  const showSaved = () => {
    setIsSavedNotice(true);
    setTimeout(() => setIsSavedNotice(false), 3000);
  };

  const saveLabData = useCallback(async (newData: LabWebsiteData) => {
    const clean = stripLegacy(newData);
    const { error } = await supabase
      .from('site_content')
      .upsert({ id: 1, data: clean, updated_at: new Date().toISOString() });
    if (error) {
      alert('Save nahi hua: ' + error.message);
      return;
    }
    setData(mergeWithDefaults(clean));
    showSaved();
  }, []);

  const resetToDefaults = useCallback(() => {
    if (window.confirm('Are you sure you want to reset all content and photos back to factory defaults? Any custom edits will be reverted.')) {
      saveLabData(DEFAULT_LAB_DATA);
    }
  }, [saveLabData]);

  const exportDataJson = useCallback(() => {
    const jsonStr = JSON.stringify(stripLegacy(data), null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mn-dental-lab-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [data]);

  const importDataJson = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const parsed = JSON.parse(e.target?.result as string);
        if (!parsed.business || !parsed.services) {
          throw new Error('Invalid file structure. Must contain business and services data.');
        }
        await saveLabData(parsed);
      } catch (err: any) {
        alert('Error importing JSON file: ' + (err.message || 'Invalid format'));
      }
    };
    reader.readAsText(file);
  }, [saveLabData]);

  // --- Owner authentication (Supabase) ---
  const loginAdmin = useCallback(async (email: string, password: string): Promise<string | null> => {
    const { data: res, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      if (/confirm/i.test(error.message)) return 'Email abhi confirm nahi hua. Inbox mein confirmation link dabaiye.';
      return 'Email ya password galat hai.';
    }
    if (res.user?.email?.toLowerCase() !== OWNER_EMAIL) {
      await supabase.auth.signOut();
      return 'Yeh account owner ka nahi hai. Sirf owner login kar sakte hain.';
    }
    return null;
  }, []);

  const signUpOwner = useCallback(async (email: string, password: string): Promise<string> => {
    if (email.trim().toLowerCase() !== OWNER_EMAIL) return 'Sirf owner email se account ban sakta hai.';
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) return 'Error: ' + error.message;
    return 'Account ban gaya. Ab ' + OWNER_EMAIL + ' ka inbox kholiye aur confirmation link dabaiye, phir login kariye.';
  }, []);

  const sendPasswordReset = useCallback(async (email: string): Promise<string> => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin,
    });
    if (error) return 'Error: ' + error.message;
    return 'Password reset link ' + email.trim() + ' pe bhej diya hai. Email kholiye aur link dabaiye.';
  }, []);

  const updatePassword = useCallback(async (newPassword: string): Promise<string | null> => {
    if (newPassword.length < 6) return 'Password kam se kam 6 characters ka hona chahiye.';
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return 'Error: ' + error.message;
    setIsRecovery(false);
    return null;
  }, []);

  const logoutAdmin = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  // Helper to compress and convert file upload to data URL
  const processImageUpload = useCallback((file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith('image/')) {
        reject(new Error('Selected file is not an image.'));
        return;
      }
      const reader = new FileReader();
      reader.onload = (readerEvent) => {
        const img = new Image();
        img.onload = () => {
          // Scale down image to keep saved content small
          const MAX_WIDTH = 1200;
          const MAX_HEIGHT = 1200;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height = Math.round((height * MAX_WIDTH) / width);
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width = Math.round((width * MAX_HEIGHT) / height);
              height = MAX_HEIGHT;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(readerEvent.target?.result as string);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          // Compress to JPEG 0.82 quality
          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.82);
          resolve(compressedDataUrl);
        };
        img.onerror = () => {
          reject(new Error('Failed to load image for compression.'));
        };
        img.src = readerEvent.target?.result as string;
      };
      reader.onerror = () => {
        reject(new Error('Failed to read file.'));
      };
      reader.readAsDataURL(file);
    });
  }, []);

  return {
    data,
    saveLabData,
    resetToDefaults,
    exportDataJson,
    importDataJson,
    isAdminLoggedIn,
    loginAdmin,
    logoutAdmin,
    signUpOwner,
    sendPasswordReset,
    updatePassword,
    isRecovery,
    isSavedNotice,
    processImageUpload
  };
}
