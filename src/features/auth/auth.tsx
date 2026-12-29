import {
  ArrowRight,
  Building2,
  Check,
  ChevronLeft,
  GraduationCap,
  LockKeyhole,
  Mail,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from "lucide-react";
import { Field, Form, Formik } from "formik";
import { lazy, Suspense, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Theme, University } from "../../types";
import { Button, PasswordInput } from "../../shared/components/ui";
import { ApiError, authApi, masterDataApi, type AuthResponse, type StudentDetails } from "../../lib/auth-api";
import { toast } from "../../shared/components/toast";
import { ConfirmHost } from "../../shared/components/confirm-dialog";
import { saveSession, tokenExpiry, type AccountRole } from "../../lib/session";
import { paths } from "../../lib/routes";
import { preload, screens } from "../../lib/screens";
import { RegistrationSkeleton } from "../registration/registration-skeleton";
import { SiteNav } from "./site-nav";
import { CafeRegisterForm } from "./cafe-register-form";
import { LoginHero } from "./login-hero";
import { HomePage } from "../home/home-page";
import "../../styles/login-screen.css";
import "../../styles/auth-layout.css";
import "../../styles/auth-role.css";
import "../../styles/auth-mobile-fix.css";
import "../../styles/auth-navbar.css";
import "../../styles/cafe.css";
// The registration form and password reset are only needed after the user picks them, so they
// are fetched on demand (see lib/screens.ts) instead of with the sign-in screen.
const StudentRegistrationForm = lazy(screens.registration);
const ForgotPasswordFlow = lazy(screens.forgotPassword);


export type UserRole = "admin" | "student" | "cyber-cafe";
type PublicPage = "home" | "features" | "contact";
type StudentFlow = "login" | "register" | "details";

// Which public / sign-in screen to show; each one has its own URL (see lib/routes.ts and App.tsx)
export type SignInView =
  | PublicPage
  | "register"
  | "login"
  | "forgot-password"
  | "admin-login"
  | "cafe-login"
  | "cafe-register";

// The sign-in page an account belongs to: SUPER_ADMIN and UNIVERSITY_ADMIN both use the administrator login
const roleOf = (accountRole: AccountRole): UserRole =>
  accountRole === "STUDENT" ? "student" : accountRole === "CYBER_CAFE" ? "cyber-cafe" : "admin";

const LOGIN_NAMES: Record<UserRole, string> = {
  student: "Student login / विद्यार्थी लॉगिन",
  admin: "Administrator login",
  "cyber-cafe": "Cyber cafe login",
};
const ACCOUNT_NAMES: Record<UserRole, string> = {
  student: "a student",
  admin: "an administrator",
  "cyber-cafe": "a cyber cafe",
};

// Shown when valid credentials are used on another role's sign-in page
const wrongPortalMessage = (accountRole: UserRole) =>
  `This is ${ACCOUNT_NAMES[accountRole]} account and cannot sign in here. Please use ${LOGIN_NAMES[accountRole]}.`;

interface SignInProps {
  view: SignInView;
  onAuthenticated: (
    role: UserRole,
    studentName?: string,
    registration?: Partial<StudentDetails>,
    accountRole?: AccountRole,
    // Cyber cafe: whether a super admin has approved it
    cafeVerified?: boolean,
  ) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
}
interface BilingualTextProps {
  english: string;
  hindi: string;
  className?: string;
}

const publicPages: Record<
  PublicPage,
  { eyebrow: string; title: string; description: string; hindi: string }
> = {
  home: {
    eyebrow: "WELCOME TO FICUS GLOBAL",
    title: "A simpler way to manage internships.",
    description:
      "One trusted place for students, colleges, and programme teams.",
    hindi: "विद्यार्थियों, कॉलेजों और कार्यक्रम टीमों के लिए एक भरोसेमंद जगह।",
  },
  features: {
    eyebrow: "WHAT YOU CAN DO",
    title: "Everything important, without the confusion.",
    description:
      "Students can see their journey clearly while administrators can keep every programme on track.",
    hindi:
      "विद्यार्थी अपनी यात्रा आसानी से देख सकते हैं और प्रशासक हर कार्यक्रम को व्यवस्थित रख सकते हैं।",
  },
  contact: {
    eyebrow: "CONTACT",
    title: "We are here to help.",
    description:
      "Get in touch with the Ficus Global support team for access and programme queries.",
    hindi:
      "पहुँच और कार्यक्रम से जुड़े प्रश्नों के लिए फिकस ग्लोबल सहायता टीम से संपर्क करें।",
  },
};

function BilingualText({ english, hindi, className }: BilingualTextProps) {
  return (
    <span className={`bilingual-text ${className ?? ""}`}>
      <span>{english}</span>
      <span lang="hi">{hindi}</span>
    </span>
  );
}
interface CredentialsFormProps {
  role: UserRole;
  onSubmit: (values: CredentialsValues) => void;
  // The sign-up page of this role (students and cyber cafes), offered under the sign-in form
  onRegister?: () => void;
  onCyberCafeRegister?: () => void;
  onForgotPassword?: () => void;
  // After too many wrong passwords (429) sign-in is refused until this time (ms)
  lockedUntil?: number | null;
}

interface CredentialsValues {
  email: string;
  password: string;
}

function CredentialsForm({
  role,
  onSubmit,
  onRegister,
  onCyberCafeRegister,
  onForgotPassword,
  lockedUntil,
}: CredentialsFormProps) {
  // Ticks once a second while sign-in is locked, so the button shows the time left and opens again by itself
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!lockedUntil || lockedUntil <= Date.now()) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);
  const waitSeconds = lockedUntil ? Math.max(0, Math.ceil((lockedUntil - now) / 1000)) : 0;
  const accountLabel =
    role === "admin"
      ? "Administrator"
      : role === "cyber-cafe"
        ? "Cyber cafe"
        : "Student";
  return (
    <Formik
      initialValues={{
        email: "",
        password: "",
      }}
      validate={(values) => {
        const errors: Record<string, string> = {};
        if (!values.email) errors.email = "Email is required.";
        if (!values.password) errors.password = "Password is required.";
        else if (values.password.length < 8)
          errors.password = "Password must be at least 8 characters.";
        return errors;
      }}
      onSubmit={onSubmit}
    >
      {({ errors, touched }) => (
        <Form className="auth-form">
          <label>
            {accountLabel} email
            <div className="auth-input">
              <Mail size={17} />
              <Field
                className="input"
                name="email"
                type="email"
                placeholder={
                  role === "admin" ? "admin@university.edu" : "you@email.com"
                }
                required
              />
            </div>
            {touched.email && errors.email && (
              <small className="field-error">{errors.email}</small>
            )}
          </label>
          <label>
            Password
            <div className="auth-input">
              <LockKeyhole size={17} />
              <Field
                className="input"
                name="password"
                as={PasswordInput}
                placeholder="At least 8 characters"
                minLength={8}
                required
              />
            </div>
            {touched.password && errors.password && (
              <small className="field-error">{errors.password}</small>
            )}
          </label>
          {onForgotPassword && (
            <button type="button" className="forgot-password" onClick={onForgotPassword} onPointerEnter={() => preload("forgotPassword")}>
              Forgot password?
            </button>
          )}
          <Button type="submit" disabled={waitSeconds > 0}>
            {waitSeconds > 0 ? (
              `Try again in ${Math.floor(waitSeconds / 60)}:${String(waitSeconds % 60).padStart(2, "0")}`
            ) : (
              <>
                Sign in <ArrowRight size={16} />
              </>
            )}
          </Button>
          {onRegister && (
            <p className="auth-switch-line">
              {role === "student" ? (
                <>
                  New student? / नए विद्यार्थी? <button type="button" onClick={onRegister}>Create an account / पंजीकरण करें</button>
                </>
              ) : (
                <>
                  New cyber cafe? <button type="button" onClick={onRegister}>Register your cyber cafe</button>
                </>
              )}
            </p>
          )}
          {role === "student" && onCyberCafeRegister && (
            <button
              type="button"
              className="auth-role-switch"
              onClick={onCyberCafeRegister}
            >
              Register a cyber cafe instead <ArrowRight size={15} />
            </button>
          )}
        </Form>
      )}
    </Formik>
  );
}

export function SignIn({ view, onAuthenticated, theme, setTheme }: SignInProps) {
  const navigate = useNavigate();
  // Warm the cache while the user is still on the landing page, so the registration form's
  // dropdowns appear without waiting. Failures are ignored here; the form retries on its own.
  useEffect(() => {
    void Promise.allSettled([
      masterDataApi.config(),
      masterDataApi.courses(),
      masterDataApi.degrees(),
      masterDataApi.academicSessions(),
      masterDataApi.majorSubjects(),
    ]);
  }, []);
  // The role, flow and page all follow from the URL
  const role: UserRole = view === "admin-login" ? "admin" : view === "cafe-login" || view === "cafe-register" ? "cyber-cafe" : "student";
  const studentFlow: StudentFlow = view === "register" ? "details" : view === "cafe-register" ? "register" : "login";
  const publicPage: PublicPage | null = view === "home" || view === "features" || view === "contact" ? view : null;
  const [authError, setAuthError] = useState("");
  // 429 after too many wrong passwords: the sign-in button waits until then
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  // Student "Forgot password" flow, shown in place of the sign-in form
  const resetting = view === "forgot-password";
  // A message from one screen must not show on the next
  useEffect(() => setAuthError(""), [view]);
  const registering = role === "student" && studentFlow !== "login";
  const cyberCafeRegistering =
    role === "cyber-cafe" && studentFlow === "register";
  const isRegistration = registering || cyberCafeRegistering;
  const detailsStep = role === "student" && studentFlow === "details";
  // Role menu: a student goes to registration, an administrator to sign-in, a cyber cafe to cafe registration
  const selectRole = (nextRole: UserRole) =>
    navigate(nextRole === "student" ? paths.register : nextRole === "admin" ? paths.adminLogin : paths.cafeRegister);
  const showLogin = () => navigate(paths.login);
  const showRegister = () => navigate(paths.register);
  const showCyberCafeRegister = () => navigate(paths.cafeRegister);
  const showCyberCafeLogin = () => navigate(paths.cafeLogin);
  const handleAuthResponse = (
    response: AuthResponse,
    successMessage?: string,
    registration?: Partial<StudentDetails>,
  ) => {
    const signedInRole = roleOf(response.role);
    localStorage.setItem("authToken", response.token);
    localStorage.setItem("userId", response.userId);
    saveSession({ role: signedInRole, accountRole: response.role, name: response.name, cafeVerified: response.cyberCafeVerified, expiresAt: tokenExpiry(response.token) });
    toast.success(successMessage ?? "Authentication completed successfully.");
    onAuthenticated(
      signedInRole,
      response.name,
      registration,
      response.role,
      response.cyberCafeVerified,
    );
  };
  const submitCredentials = async (values: CredentialsValues) => {
    setAuthError("");
    // Start downloading the screen this role opens next, in parallel with the sign-in request
    if (role === "admin") preload("admin");
    else if (role === "student") preload("studentHome", "letter");
    else if (role === "cyber-cafe") preload("cyberCafe");
    const operation = role === "cyber-cafe"
        ? "Cyber cafe sign-in"
        : role === "admin"
          ? "Administrator sign-in"
          : "Student sign-in";
    try {
      const response = await authApi.login(values.email, values.password);
      // Each sign-in page admits only its own role. On a mismatch nothing is stored and the
      // token is dropped, so the user stays signed out on this page.
      if (roleOf(response.role) !== role) {
        throw new Error(wrongPortalMessage(roleOf(response.role)));
      }
      handleAuthResponse(response, `${operation} successful.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to continue. Please try again.";
      setAuthError(message);
      toast.error(`${operation} failed: ${message}`);
      // "Too many wrong passwords. Please try again in X minute(s)…": the button waits that long (1 minute if not said)
      if (error instanceof ApiError && error.status === 429) {
        const minutes = Number(/(\d+)\s*minute/i.exec(message)?.[1] ?? 1);
        setLockedUntil(Date.now() + Math.max(1, minutes) * 60_000);
      }
    }
  };
  const navigation = (
    <SiteNav
      role={role}
      page={publicPage}
      action={view === "login" ? "login" : view === "register" ? "register" : null}
      theme={theme}
      setTheme={setTheme}
    />
  );
  // The home page is a full landing page of its own
  if (publicPage === "home") {
    return (
      <main className="home-screen">
        {navigation}
        <HomePage onRegister={showRegister} onLogin={showLogin} onCafeRegister={showCyberCafeRegister} onCafeLogin={showCyberCafeLogin} />
      </main>
    );
  }
  if (publicPage) {
    const page = publicPages[publicPage];
    return (
      <main className={`auth-page public-auth-page auth-${role}`}>
        {navigation}
        <section className="public-page">
          <span className="auth-eyebrow">{page.eyebrow}</span>
          <h1>{page.title}</h1>
          <BilingualText english={page.description} hindi={page.hindi} />
            <Button onClick={showRegister} onPointerEnter={() => preload("registration")} onFocus={() => preload("registration")}>
              Get started <ArrowRight size={16} />
            </Button>
        </section>
      </main>
    );
  }
  // Registration is a page of its own: a fixed-height card with the stepper, so it does not use the sign-in layout
  if (detailsStep) {
    return (
      <main className="reg-page">
        {navigation}
        <ConfirmHost />
        <div className="reg-stage">
          <Suspense fallback={<RegistrationSkeleton />}>
            <StudentRegistrationForm
              onComplete={handleAuthResponse}
              onSignIn={showLogin}
              headerAction={
                <button type="button" className="reg-signin" onClick={showLogin}>
                  <span className="reg-signin-long">Already registered? </span>Sign in<span className="reg-signin-hi"> / साइन इन करें</span>
                </button>
              }
            />
          </Suspense>
          <p className="reg-alt">
            Registering a cyber cafe? <button type="button" onClick={showCyberCafeRegister}>Register a cyber cafe</button>
          </p>
        </div>
      </main>
    );
  }
  const title = detailsStep
    ? ["Internship registration", "इंटर्नशिप पंजीकरण"]
    : registering
      ? ["Create your internship account", "अपना इंटर्नशिप अकाउंट बनाएं"]
      : [
          "Sign in to your internship account",
          "अपने इंटर्नशिप अकाउंट में साइन इन करें",
        ];
  const description = detailsStep
    ? [
        "Complete the six steps below to finish your internship registration.",
        "इंटर्नशिप पंजीकरण पूरा करने के लिए नीचे दिए गए छह चरण पूरे करें।",
      ]
    : registering
      ? [
          "Use your email and a password of at least 8 characters to begin registration.",
          "पंजीकरण शुरू करने के लिए अपना ईमेल और कम से कम 8 अक्षरों का पासवर्ड उपयोग करें।",
        ]
      : [
          "Sign in with the email and password you used for your internship account.",
          "अपने इंटर्नशिप अकाउंट के ईमेल और पासवर्ड से साइन इन करें।",
        ];
  return (
    <main className={`login-screen auth-${role}`}>
      {navigation}
      <LoginHero role={role} registering={isRegistration} />
      <section className="signin-panel">
        <div className="auth-card">
          <div className="auth-card-heading">
            <span className="auth-eyebrow">
              {resetting
                ? "PASSWORD RESET / पासवर्ड रीसेट"
                : cyberCafeRegistering
                ? "CYBER CAFE REGISTRATION"
                : registering
                  ? "STUDENT REGISTRATION / विद्यार्थी पंजीकरण"
                  : role === "student"
                    ? "STUDENT LOGIN / विद्यार्थी लॉगिन"
                    : role === "cyber-cafe"
                      ? "CYBER CAFE LOGIN"
                      : "ADMINISTRATOR LOGIN"}
            </span>
            <h2>
              {resetting ? (
                "Reset your password"
              ) : role === "student" ? (
                <BilingualText english={title[0]} hindi={title[1]} />
              ) : role === "cyber-cafe" ? (
                cyberCafeRegistering ? (
                  "Register your cyber cafe"
                ) : (
                  "Sign in to your cyber cafe workspace"
                )
              ) : (
                "Sign in to your admin workspace"
              )}
            </h2>
            {resetting ? (
              <p>Enter your registered email, the 6-digit code we send you, and a new password.</p>
            ) : role === "student" ? (
              <BilingualText
                className="auth-description-bilingual"
                english={description[0]}
                hindi={description[1]}
              />
            ) : role === "cyber-cafe" ? (
              <p>
                {cyberCafeRegistering
                  ? "Verify your email and create a business account. An administrator approves it before you can register students."
                  : "Use your cyber cafe email and password to sign in."}
              </p>
            ) : (
              <p>
                Use your administrator account to manage university programmes.
              </p>
            )}
          </div>
          {detailsStep ? (
            <>
              <button
                type="button"
                className="auth-login-inline registration-login-link"
                onClick={showLogin}
              >
                Already registered? Sign in / पहले से पंजीकृत? साइन इन करें
              </button>
              <Suspense fallback={<div className="app-loading" role="status"><div className="spinner" /></div>}>
                <StudentRegistrationForm onComplete={handleAuthResponse} />
              </Suspense>
              <button
                type="button"
                className="auth-role-switch student-registration-switch"
                onClick={showCyberCafeRegister}
              >
                Register a cyber cafe instead <ArrowRight size={15} />
              </button>
            </>
          ) : (
            <>
              {!resetting && (
              <div className={`role-context role-${role}`}>
                <span>
                  {role === "admin" ? (
                    <Building2 size={16} />
                  ) : (
                    <GraduationCap size={16} />
                  )}
                </span>
                {role === "student" ? (
                  <BilingualText
                    english={
                      registering
                        ? "After creating your account, share a few details to finish registration."
                        : "Your internship details will open after sign in."
                    }
                    hindi={
                      registering
                        ? "अकाउंट बनाने के बाद पंजीकरण पूरा करने के लिए कुछ जानकारी भरें।"
                        : "साइन इन करने के बाद आपकी इंटर्नशिप की जानकारी खुल जाएगी।"
                    }
                  />
                ) : (
                  <p>
                    {role === "cyber-cafe"
                      ? "Your cyber cafe account can register and manage students."
                      : "You will choose a university after signing in."}
                  </p>
                )}
              </div>
              )}
              {resetting ? (
                <Suspense fallback={<div className="app-loading" role="status"><div className="spinner" /></div>}>
                  <ForgotPasswordFlow
                    onBack={() => navigate(paths.login)}
                    onDone={() => {
                      navigate(paths.login);
                      toast.success("Password reset. Please sign in with your new password.");
                    }}
                  />
                </Suspense>
              ) : cyberCafeRegistering ? (
                <CafeRegisterForm
                  onRegistered={(response) => handleAuthResponse(response, "Cyber cafe account created. You can register students once an administrator approves it.")}
                  onLogin={showCyberCafeLogin}
                />
              ) : (
                <CredentialsForm
                  key={role}
                  role={role}
                  onRegister={role === "student" ? showRegister : role === "cyber-cafe" ? showCyberCafeRegister : undefined}
                  onCyberCafeRegister={showCyberCafeRegister}
                  onForgotPassword={role === "student" ? () => navigate(paths.forgotPassword) : undefined}
                  onSubmit={submitCredentials}
                  lockedUntil={lockedUntil}
                />
              )}
              {!resetting && authError && (
                <p className="auth-api-error" role="alert">
                  {authError}
                </p>
              )}
            </>
          )}
          <p className="auth-help">
            Need help? / मदद चाहिए? <button>Contact support</button>
          </p>
        </div>
      </section>
    </main>
  );
}
