import { ArrowRight, CircleAlert, LoaderCircle, LockKeyhole, Mail, Pencil, Send, ShieldCheck } from "lucide-react";
import { Field, Form, Formik } from "formik";
import { useState, type ChangeEvent, type KeyboardEvent } from "react";
import { ApiError, authApi, registrationEmailApi, type AuthResponse, type EmailVerificationResult } from "../../lib/auth-api";
import { preload } from "../../lib/screens";
import { toast } from "../../shared/components/toast";
import { Button, PasswordInput } from "../../shared/components/ui";
import { EmailOtp } from "../registration/email-otp";
import { MOBILE_PATTERN } from "../registration/use-mobile-availability";

const EMPTY = { shopName: "", ownerName: "", address: "", mobileNo: "", email: "", password: "", confirmPassword: "" };
type Values = typeof EMPTY;
type FieldName = keyof Values;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(values: Values) {
  const errors: Partial<Values> = {};
  if (!values.shopName.trim()) errors.shopName = "Shop name is required.";
  if (!values.ownerName.trim()) errors.ownerName = "Owner name is required.";
  if (!values.address.trim()) errors.address = "Address is required.";
  if (!MOBILE_PATTERN.test(values.mobileNo)) errors.mobileNo = "Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9.";
  if (!values.email.trim()) errors.email = "Email is required.";
  else if (!EMAIL_PATTERN.test(values.email.trim())) errors.email = "Enter a valid email address.";
  if (!values.password) errors.password = "Password is required.";
  else if (values.password.length < 8) errors.password = "Password must be at least 8 characters.";
  if (!values.confirmPassword) errors.confirmPassword = "Please confirm your password.";
  else if (values.confirmPassword !== values.password) errors.confirmPassword = "Passwords do not match.";
  return errors;
}

// The proof that this email was verified. The register request needs its token: usable once, for 30 minutes.
interface EmailProof {
  email: string;
  token: string;
  expiresAt: number;
}

// The field a message-only error of POST /auth/register/cybercafe belongs to
function fieldOf(error: ApiError): FieldName | undefined {
  if (/passwords? do(es)? not match/i.test(error.message)) return "confirmPassword";
  if (error.status === 409) return /mobile/i.test(error.message) ? "mobileNo" : /email/i.test(error.message) ? "email" : undefined;
  return undefined;
}

interface CafeRegisterFormProps {
  onRegistered: (response: AuthResponse) => void;
  onLogin: () => void;
}

// Cyber cafe sign-up: the email is verified with a 6-digit code first (the endpoints student registration uses),
// then the account is created. It can sign in at once, but registers students only after a super admin approves it.
export function CafeRegisterForm({ onRegistered, onLogin }: CafeRegisterFormProps) {
  const [proof, setProof] = useState<EmailProof | null>(null);
  // The address a code was requested for; the email box is locked until it is verified or changed
  const [codeEmail, setCodeEmail] = useState("");
  // What the backend said about a field's value: shown until that value changes
  const [serverErrors, setServerErrors] = useState<Partial<Record<FieldName, { text: string; value: string }>>>({});
  const [formError, setFormError] = useState("");

  const reportField = (field: FieldName, text: string, value: string) => setServerErrors((current) => ({ ...current, [field]: { text, value } }));

  const verifyAgain = () => {
    setProof(null);
    setCodeEmail("");
  };

  const submit = async (values: Values) => {
    setFormError("");
    const email = values.email.trim();
    if (!proof || proof.email !== email || Date.now() >= proof.expiresAt) {
      if (proof) verifyAgain();
      setFormError(proof ? "Email verification has expired. Please verify your email again." : "Please verify your email with the 6-digit code before registering.");
      return;
    }
    preload("cyberCafe");
    try {
      const response = await authApi.registerCyberCafe({
        ownerName: values.ownerName.trim(),
        shopName: values.shopName.trim(),
        email,
        emailVerificationToken: proof.token,
        mobileNo: values.mobileNo,
        password: values.password,
        confirmPassword: values.confirmPassword,
        address: values.address.trim(),
      });
      onRegistered(response);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to continue. Please try again.";
      setFormError(message);
      toast.error(message);
      if (!(error instanceof ApiError)) return;
      Object.entries(error.fieldErrors).forEach(([field, text]) => {
        if (field in EMPTY) reportField(field as FieldName, text, values[field as FieldName]);
      });
      const field = fieldOf(error);
      if (field) reportField(field, message, values[field]);
      // The token was refused (missing, expired, used, or for another address)
      if (error.fieldErrors.emailVerificationToken || (error.status === 400 && /verif/i.test(error.message))) verifyAgain();
    }
  };

  return (
    <Formik initialValues={EMPTY} validate={validate} onSubmit={submit}>
      {({ errors, touched, values, isSubmitting, setFieldValue, setFieldTouched }) => {
        const email = values.email.trim();
        const verified = proof !== null && proof.email === email;
        const server = (field: FieldName) => (serverErrors[field]?.value === values[field] ? serverErrors[field]?.text : undefined);
        const message = (field: FieldName) => {
          const text = (touched[field] && errors[field]) || server(field);
          return text ? <small className="field-error">{text}</small> : null;
        };
        const sendCode = () => {
          setFormError("");
          if (!EMAIL_PATTERN.test(email)) {
            void setFieldTouched("email", true);
            return;
          }
          setServerErrors((current) => ({ ...current, email: undefined }));
          setCodeEmail(email);
        };

        return (
          <Form className="auth-form" noValidate>
            <label>
              Cyber cafe / shop name
              <div className="auth-input auth-input-plain">
                <Field className="input" name="shopName" placeholder="Your shop name" required />
              </div>
              {message("shopName")}
            </label>
            <label>
              Owner name
              <div className="auth-input auth-input-plain">
                <Field className="input" name="ownerName" placeholder="Owner's full name" required />
              </div>
              {message("ownerName")}
            </label>
            <label className="auth-span-2">
              Shop address
              <div className="auth-input auth-input-plain">
                <Field className="input" name="address" placeholder="Full business address" required />
              </div>
              {message("address")}
            </label>
            <label>
              Mobile number
              <div className="auth-input auth-input-plain">
                <Field
                  className="input"
                  name="mobileNo"
                  inputMode="numeric"
                  placeholder="10-digit mobile number"
                  required
                  onChange={(event: ChangeEvent<HTMLInputElement>) =>
                    void setFieldValue("mobileNo", event.target.value.trim().replace(/^\+91/, "").replace(/\D/g, "").slice(0, 10))
                  }
                />
              </div>
              {message("mobileNo")}
            </label>
            <label>
              Cyber cafe email
              <div className="auth-input">
                <Mail size={17} />
                <Field
                  className="input"
                  name="email"
                  type="email"
                  placeholder="you@email.com"
                  required
                  readOnly={verified || codeEmail !== ""}
                  onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
                    // Enter asks for the code instead of submitting the form
                    if (event.key !== "Enter" || verified) return;
                    event.preventDefault();
                    if (!codeEmail) sendCode();
                  }}
                />
              </div>
              {message("email")}
            </label>

            <div className="cafe-verify">
              {verified ? (
                <p className="cafe-verify-line is-ok" role="status">
                  <ShieldCheck size={16} /> Email verified
                  <button type="button" onClick={verifyAgain} disabled={isSubmitting}>
                    <Pencil size={13} /> Change email
                  </button>
                </p>
              ) : codeEmail ? (
                <>
                  <p className="cafe-verify-line">
                    <span className="action-note">
                      Enter the 6-digit code sent to <b>{codeEmail}</b>
                    </span>
                    <button type="button" onClick={verifyAgain}>
                      <Pencil size={13} /> Use a different email
                    </button>
                  </p>
                  <EmailOtp<EmailVerificationResult>
                    key={codeEmail}
                    email={codeEmail}
                    autoSend
                    api={registrationEmailApi}
                    onSendFailed={(error) => {
                      // 409: this email already has an account
                      if (!(error instanceof ApiError) || error.status !== 409) return;
                      reportField("email", error.message, values.email);
                      setCodeEmail("");
                    }}
                    onVerified={(result) => {
                      setFormError("");
                      // Dropped a minute early, so it cannot expire on the way to the server
                      setProof({ email: codeEmail, token: result.emailVerificationToken, expiresAt: Date.now() + ((result.expiresInMinutes ?? 30) - 1) * 60_000 });
                    }}
                  />
                </>
              ) : (
                <p className="cafe-verify-line">
                  <span className="action-note">
                    <CircleAlert size={15} /> Verify your email to create the account.
                  </span>
                  <Button type="button" className="cafe-verify-send" onClick={sendCode}>
                    <Send size={15} /> Send verification code
                  </Button>
                </p>
              )}
            </div>

            <label>
              Password
              <div className="auth-input">
                <LockKeyhole size={17} />
                <Field className="input" name="password" as={PasswordInput} autoComplete="new-password" placeholder="At least 8 characters" required />
              </div>
              {message("password")}
            </label>
            <label>
              Confirm password
              <div className="auth-input">
                <LockKeyhole size={17} />
                <Field className="input" name="confirmPassword" as={PasswordInput} autoComplete="new-password" placeholder="Re-enter your password" required />
              </div>
              {message("confirmPassword")}
            </label>
            {formError && (
              <p className="auth-api-error" role="alert">
                {formError}
              </p>
            )}
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <LoaderCircle className="spin" size={16} />} Create account <ArrowRight size={16} />
            </Button>
            <button type="button" className="auth-login-inline" onClick={onLogin}>
              Already registered? Sign in instead.
            </button>
          </Form>
        );
      }}
    </Formik>
  );
}
