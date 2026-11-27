import { useState } from 'react';

function AuthPage({
  authMode,
  form,
  message,
  isSubmitting,
  onModeChange,
  onForgotPassword,
  onRequestPasswordReset,
  onResetPassword,
  passwordResetToken,
  onFieldChange,
  onSubmit,
  onBack,
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState('');
  const fieldClass = 'w-full rounded-xl border border-gray-300 bg-gray-50 px-4 py-3 text-gray-900 outline-none transition focus:border-gray-600 focus:ring-2 focus:ring-gray-200';
  const isStandardAuth = authMode === 'login' || authMode === 'register';
  const heading = {
    login: 'Log in to your account',
    register: 'Create your account',
    forgotPassword: 'Forgot your password?',
    resetPassword: 'Choose a new password',
  }[authMode];

  const handleFormSubmit = (event) => {
    if (authMode === 'forgotPassword') {
      event.preventDefault();
      onRequestPasswordReset(form.email);
      return;
    }

    if (authMode === 'resetPassword') {
      event.preventDefault();
      setLocalError('');
      if (!passwordResetToken) {
        setLocalError('This password reset link is invalid or expired. Request a new one.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
      onResetPassword(newPassword);
      return;
    }

    onSubmit(event);
  };

  return (
    <div className="grid min-h-screen place-items-center bg-gray-100 px-4 py-8">
      <div className="w-full max-w-lg rounded-3xl border border-gray-300 bg-white p-5 sm:p-7">
        <button className="mb-5 rounded-xl border border-gray-300 bg-white px-4 py-3 font-semibold text-gray-900 transition hover:bg-gray-50" onClick={onBack} type="button">
          ← Back to home
        </button>

        <div>
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.15em] text-gray-600">Welcome</p>
          <h1 className="m-0 text-3xl font-bold leading-tight text-gray-900 sm:text-4xl">{heading}</h1>
        </div>

        {isStandardAuth ? (
          <div className="my-6 grid grid-cols-2 gap-2 rounded-xl border border-gray-300 bg-gray-50 p-1.5">
            <button
              className={authMode === 'login' ? 'rounded-lg border border-gray-700 bg-gray-700 px-3 py-3 font-semibold text-white' : 'rounded-lg border border-transparent bg-transparent px-3 py-3 font-semibold text-gray-600 hover:text-gray-900'}
              onClick={() => onModeChange('login')}
              type="button"
            >
              Login
            </button>
            <button
              className={authMode === 'register' ? 'rounded-lg border border-gray-700 bg-gray-700 px-3 py-3 font-semibold text-white' : 'rounded-lg border border-transparent bg-transparent px-3 py-3 font-semibold text-gray-600 hover:text-gray-900'}
              onClick={() => onModeChange('register')}
              type="button"
            >
              Register
            </button>
          </div>
        ) : authMode === 'resetPassword' ? (
          <p className="mb-6 mt-3 text-sm leading-6 text-gray-600">
            Choose a new password of at least 6 characters and confirm it below.
          </p>
        ) : null}

        <form onSubmit={handleFormSubmit} className={`flex flex-col gap-4 ${authMode === 'forgotPassword' ? 'mt-6' : ''}`}>
          {isStandardAuth && authMode === 'register' && (
            <label className="flex flex-col gap-2 text-sm text-gray-600">
              <span>Full name</span>
              <input className={fieldClass} type="text" name="name" value={form.name} onChange={onFieldChange} placeholder="John Smith" required />
            </label>
          )}

          {(isStandardAuth || authMode === 'forgotPassword') && (
            <label className="flex flex-col gap-2 text-sm text-gray-600">
              <span>{authMode === 'forgotPassword' ? 'Email address associated with your account' : 'Email address'}</span>
              <input className={fieldClass} type="email" name="email" value={form.email} onChange={onFieldChange} placeholder="name@example.com" autoComplete="email" required />
            </label>
          )}

          {isStandardAuth && authMode === 'register' && (
            <label className="flex flex-col gap-2 text-sm text-gray-600">
              <span>Phone</span>
              <input className={fieldClass} type="tel" name="phone" value={form.phone} onChange={onFieldChange} placeholder="+1 555 123 4567" />
            </label>
          )}

          {isStandardAuth && (
            <label className="flex flex-col gap-2 text-sm text-gray-600">
              <span>Password</span>
              <div className="relative">
                <input
                  className={`${fieldClass} pr-20`}
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  value={form.password}
                  onChange={onFieldChange}
                  placeholder="Enter your password"
                  autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                  required
                />
                <button
                  className="absolute right-3 top-1/2 -translate-y-1/2 border-0 bg-transparent p-1 text-sm font-semibold text-gray-700 hover:text-gray-900"
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              {authMode === 'login' && (
                <button
                  className="self-end border-0 bg-transparent p-0 text-sm font-semibold text-gray-700 underline underline-offset-2 hover:text-gray-900"
                  onClick={onForgotPassword}
                  type="button"
                >
                  Forgot password?
                </button>
              )}
            </label>
          )}

          {authMode === 'resetPassword' && (
            <>
              <label className="flex flex-col gap-2 text-sm text-gray-600">
                <span>New password</span>
                <input
                  className={fieldClass}
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={6}
                  required
                />
              </label>
              <label className="flex flex-col gap-2 text-sm text-gray-600">
                <span>Confirm new password</span>
                <input
                  className={fieldClass}
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={6}
                  required
                />
              </label>
            </>
          )}

          {(localError || message) && <p className="m-0 rounded-xl border border-gray-300 bg-gray-50 px-3 py-2.5 text-sm text-gray-800" role="alert">{localError || message}</p>}

          <button className="mt-2 w-full rounded-xl border border-gray-700 bg-gray-700 px-4 py-4 font-semibold text-white transition hover:bg-gray-800 disabled:cursor-wait disabled:opacity-60" disabled={isSubmitting} type="submit">
            {isSubmitting
              ? authMode === 'login' ? 'Logging in...' : authMode === 'register' ? 'Creating account...' : authMode === 'forgotPassword' ? 'Sending...' : 'Resetting...'
              : authMode === 'login' ? 'Login' : authMode === 'register' ? 'Register' : authMode === 'forgotPassword' ? 'Send reset link' : 'Reset password'}
          </button>
        </form>

        {!isStandardAuth && (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-1 text-sm text-gray-600">
            <span>{authMode === 'forgotPassword' ? 'Remembered your password?' : 'Need a new reset link?'}</span>
            <button
              className="border-0 bg-transparent p-0 font-semibold text-gray-700 underline underline-offset-2 hover:text-gray-900"
              onClick={authMode === 'forgotPassword' ? () => onModeChange('login') : onForgotPassword}
              type="button"
            >
              {authMode === 'forgotPassword' ? 'Back to login' : 'Send another'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default AuthPage;
