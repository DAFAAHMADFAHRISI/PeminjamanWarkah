-- ============================================================================
-- Script Pembuatan Akun Admin, Petugas, dan Pegawai (Password: Nb2__3$reP1dWny)
-- Jalankan di Supabase SQL Editor
-- ============================================================================

DO $$
DECLARE
  v_pw_hash TEXT := extensions.crypt('Nb2__3$reP1dWny', extensions.gen_salt('bf'));
  v_admin_id UUID := gen_random_uuid();
  v_petugas_id UUID := gen_random_uuid();
  v_pegawai_id UUID := gen_random_uuid();
BEGIN
  -- 1. Pastikan akun admin@kantah.com (jika sudah ada) diubah menjadi role 'admin'
  UPDATE public.profiles
  SET role = 'admin', is_active = true
  WHERE email = 'admin@kantah.com';

  -- 2. Buat akun Petugas Arsip (petugas@kantah.com) jika belum ada
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'petugas@kantah.com') THEN
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_petugas_id,
      'authenticated',
      'authenticated',
      'petugas@kantah.com',
      v_pw_hash,
      now(),
      '{"provider":"email","providers":["email"],"role":"petugas"}'::jsonb,
      '{"full_name":"Petugas Arsip Kantah","nip":"199201012020011001","unit_kerja":"Seksi Survei dan Pemetaan"}'::jsonb,
      now(), now(), '', '', '', ''
    );

    INSERT INTO auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(),
      v_petugas_id,
      jsonb_build_object('sub', v_petugas_id::text, 'email', 'petugas@kantah.com'),
      'email',
      v_petugas_id::text,
      now(), now(), now()
    );
  ELSE
    UPDATE auth.users
    SET encrypted_password = v_pw_hash, email_confirmed_at = COALESCE(email_confirmed_at, now())
    WHERE email = 'petugas@kantah.com';

    UPDATE public.profiles
    SET role = 'petugas', is_active = true
    WHERE email = 'petugas@kantah.com';
  END IF;

  -- 3. Buat akun Pegawai (pegawai@kantah.com) jika belum ada
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'pegawai@kantah.com') THEN
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_pegawai_id,
      'authenticated',
      'authenticated',
      'pegawai@kantah.com',
      v_pw_hash,
      now(),
      '{"provider":"email","providers":["email"],"role":"pegawai"}'::jsonb,
      '{"full_name":"Pegawai Pemohon Kantah","nip":"199505052022031002","unit_kerja":"Seksi Penetapan Hak dan Pendaftaran"}'::jsonb,
      now(), now(), '', '', '', ''
    );

    INSERT INTO auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(),
      v_pegawai_id,
      jsonb_build_object('sub', v_pegawai_id::text, 'email', 'pegawai@kantah.com'),
      'email',
      v_pegawai_id::text,
      now(), now(), now()
    );
  ELSE
    UPDATE auth.users
    SET encrypted_password = v_pw_hash, email_confirmed_at = COALESCE(email_confirmed_at, now())
    WHERE email = 'pegawai@kantah.com';

    UPDATE public.profiles
    SET role = 'pegawai', is_active = true
    WHERE email = 'pegawai@kantah.com';
  END IF;
END $$;
