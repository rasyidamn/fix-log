import type { Metadata } from "next";

import { CreateUserDialog, UserRowActions } from "@/components/auth/user-admin";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import { listUsers } from "@/server/queries/users";

export const metadata: Metadata = { title: "Kelola user" };

export default async function UsersPage() {
  const users = await listUsers();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Kelola user"
        description="Akun lokal FixLog. User baru menerima password sementara dan wajib menggantinya saat login pertama. User tidak dihapus, hanya dinonaktifkan, agar riwayat tetap utuh."
        actions={<CreateUserDialog />}
      />
      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Username</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Login terakhir</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id} className={u.active ? undefined : "opacity-60"}>
                <TableCell className="font-medium">
                  {u.name}
                  {u.self ? <span className="ml-1.5 text-xs text-muted-foreground">(Anda)</span> : null}
                </TableCell>
                <TableCell className="font-mono text-sm">{u.username}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    <Badge variant={u.active ? "secondary" : "outline"}>{u.active ? "Aktif" : "Nonaktif"}</Badge>
                    <Badge variant="outline">Admin</Badge>
                    {u.mustChangePassword ? <Badge variant="outline">Password sementara</Badge> : null}
                  </div>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "Belum pernah"}
                </TableCell>
                <TableCell className="text-right">
                  {u.self ? null : <UserRowActions id={u.id} name={u.name} active={u.active} />}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
