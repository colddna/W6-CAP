import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Log in · Code Vault" };

export default function LoginPage() {
  return <AuthForm mode="login" />;
}
