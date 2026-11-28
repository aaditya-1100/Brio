import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function AccountDeletedPage() {
  return (
    <Card>
      <CardHeader className="text-center">
        <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
          <CheckCircle2 className="h-5 w-5" />
        </div>
        <CardTitle className="text-lg">Account deleted</CardTitle>
        <CardDescription>
          Your BugSnap account deletion request has been completed.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 text-center text-xs text-zinc-400">
        <p>
          Your profile, consent records, solo workspaces, comments, GitHub OAuth
          tokens, and uploaded screenshots have been permanently removed, and
          your session has been revoked.
        </p>
        <p>
          You can no longer sign in with the deleted account. If you wish to use
          BugSnap again in the future, you will need to create a new account.
        </p>
      </CardContent>
      <CardFooter className="flex flex-col gap-2">
        <Button asChild className="w-full">
          <Link href="/">Return to homepage</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
