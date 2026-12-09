import { Injectable, signal } from '@angular/core';
import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  readonly client: SupabaseClient = createClient(
    environment.supabaseUrl,
    environment.supabaseAnonKey
  );

  readonly user = signal<User | null>(null);
  readonly authReady = signal(false);
  readonly authError = signal<string | null>(null);
  readonly authMessage = signal<string | null>(null);
  readonly passwordRecovery = signal(false);

  constructor() {
    this.client.auth.getSession().then(({ data }) => {
      this.user.set(data.session?.user ?? null);
      this.authReady.set(true);
    });
    this.client.auth.onAuthStateChange((event, session) => {
      this.user.set(session?.user ?? null);
      if (event === 'PASSWORD_RECOVERY') this.passwordRecovery.set(true);
    });
  }

  async signIn(email: string, password: string): Promise<void> {
    this.authError.set(null);
    this.authMessage.set(null);
    const { error } = await this.client.auth.signInWithPassword({ email, password });
    if (error) this.authError.set(traduzErro(error.message));
  }

  async signUp(email: string, password: string): Promise<void> {
    this.authError.set(null);
    this.authMessage.set(null);
    const { data, error } = await this.client.auth.signUp({ email, password });
    if (error) {
      this.authError.set(traduzErro(error.message));
    } else if (!data.session) {
      this.authMessage.set('Conta criada. Confirme o cadastro pelo link enviado ao seu e-mail e depois entre.');
    }
  }

  async resetPassword(email: string): Promise<void> {
    this.authError.set(null);
    this.authMessage.set(null);
    const { error } = await this.client.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    if (error) {
      this.authError.set(traduzErro(error.message));
    } else {
      this.authMessage.set('Se existir uma conta com esse e-mail, você receberá um link para redefinir a senha.');
    }
  }

  async updatePassword(password: string): Promise<boolean> {
    this.authError.set(null);
    this.authMessage.set(null);
    const { error } = await this.client.auth.updateUser({ password });
    if (error) {
      this.authError.set(traduzErro(error.message));
      return false;
    }
    this.passwordRecovery.set(false);
    this.authMessage.set('Senha alterada com sucesso.');
    return true;
  }

  async signOut(): Promise<void> {
    this.passwordRecovery.set(false);
    await this.client.auth.signOut();
  }
}

function traduzErro(msg: string): string {
  if (msg.includes('Invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (msg.includes('User already registered')) return 'Já existe uma conta com esse e-mail.';
  if (msg.includes('Password should be at least')) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (msg.includes('Unable to validate email address')) return 'E-mail inválido.';
  if (msg.includes('Email not confirmed')) return 'Confirme seu e-mail antes de entrar.';
  if (msg.includes('rate limit') || msg.includes('too many')) return 'Muitas tentativas. Aguarde um pouco e tente de novo.';
  return msg;
}
