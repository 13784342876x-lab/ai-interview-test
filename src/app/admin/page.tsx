import { isAdmin } from "@/lib/auth";
import { AdminLogin } from "@/components/admin-login";
import { AdminShell } from "@/components/admin-shell";

export const dynamic = "force-dynamic";
export default async function AdminPage() { return (await isAdmin()) ? <AdminShell /> : <AdminLogin />; }
