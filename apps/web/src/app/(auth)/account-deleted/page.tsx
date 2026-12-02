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
    <Card className="surface-elevated border-border">
      <CardHeader className="p-5 pb-3 text-center">
        <div className="mx-auto mb-2.5 flex h-9 w-9 items-center justify-center rounded-md border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        </div>
        <CardTitle className="text-base font-medium tracking-tight text-foreground">
          Account deleted
        </CardTitle>
        <CardDescription className="text-[13px] text-muted-foreground">
          Your BugSnap account deletion request has been completed.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2.5 px-5 pb-4 text-center text-xs leading-relaxed text-muted-foreground">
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
      <CardFooter className="flex flex-col gap-2 px-5 pb-5 pt-1">
        <Button asChild className="w-full">
          <Link href="/">Return to homepage</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
