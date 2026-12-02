/**
 * Clerk's sign-in / sign-up card in the app's night style: navy card, gold edge and glow, gold
 * main button. Clerk's own styles are unlayered, so the class overrides that must win carry `!`.
 */
export const authAppearance = {
  variables: {
    colorPrimary: '#f2b705',
    colorPrimaryForeground: '#14153b',
    colorBackground: '#14153b',
    colorForeground: '#ffffff',
    colorMutedForeground: 'rgba(255, 255, 255, 0.6)',
    colorNeutral: '#ffffff',
    colorInput: 'rgba(255, 255, 255, 0.06)',
    colorInputForeground: '#ffffff',
    colorBorder: 'rgba(255, 255, 255, 0.18)',
    borderRadius: '0.75rem',
  },
  elements: {
    rootBox: 'w-full!',
    cardBox:
      'w-full! max-w-[400px]! rounded-2xl! border-[1.5px]! border-[#f2b705]! shadow-[0_0_0_4px_rgba(242,183,5,0.1),0_0_34px_rgba(242,183,5,0.22)]!',
    card: 'bg-[#14153b]! shadow-none!',
    headerTitle: 'text-xl! font-extrabold! text-white!',
    headerSubtitle: 'hidden! lg:block!',
    socialButtonsBlockButton: 'h-11! font-semibold! border! border-white/20! bg-white/5! hover:bg-white/10!',
    formFieldInput: 'h-11!',
    formButtonPrimary: 'h-11! font-extrabold! text-[15px]!',
    footer: 'bg-none! bg-[#101133]!',
  },
}

/** The card's words: our name, not the Clerk application's. */
export const authLocalization = {
  signIn: { start: { title: 'Sign in', subtitle: 'Welcome back to JK DIRECT' } },
  signUp: { start: { title: 'Create your account', subtitle: 'Join JK DIRECT' } },
}
