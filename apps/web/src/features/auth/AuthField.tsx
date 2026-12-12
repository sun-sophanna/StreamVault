import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";

interface AuthFieldProps {
  id: string;
  label: string;
  placeholder: string;
  type: "email" | "password";
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  error?: string;
}

export function AuthField({ id, label, placeholder, type, value, onChange, autoComplete, error }: AuthFieldProps) {
  const { t } = useTranslation("auth");
  const [visible, setVisible] = useState(false);
  return <div className="sv-auth-field">
    <Label htmlFor={id}>{label}</Label>
    <div className="sv-auth-input-wrap">
      {type === "email" ? <Mail size={18} aria-hidden="true" /> : <LockKeyhole size={18} aria-hidden="true" />}
      <Input id={id} name={id} type={type === "password" && visible ? "text" : type}
        value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete}
        aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined}
        className="sv-auth-input" />
      {type === "password" && <button type="button" className="sv-auth-visibility"
        onClick={() => setVisible((current) => !current)}
        aria-label={t(visible ? "actions.hidePassword" : "actions.showPassword")}>
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>}
    </div>
    {error && <p id={`${id}-error`} role="alert" className="sv-auth-error">{error}</p>}
  </div>;
}
