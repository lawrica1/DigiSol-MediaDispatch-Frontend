'use client';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './alert-dialog';

type Request = { message: string; resolve: (ok: boolean) => void };
let show: ((r: Request) => void) | null = null;

/** Asks before an action that is hard to undo: `if (!(await confirmAction(text))) return;` */
export function confirmAction(message: string): Promise<boolean> {
  // Without the host on the page nothing can be asked, so the action does not run.
  return new Promise((resolve) => (show ? show({ message, resolve }) : resolve(false)));
}

/** The dialog behind `confirmAction`, mounted once in the app shell. */
export function ConfirmHost() {
  const t = useTranslations('shell');
  const [req, setReq] = useState<Request | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    show = (r) => {
      setReq(r);
      setOpen(true);
    };
    return () => {
      show = null;
    };
  }, []);
  const answer = (ok: boolean) => {
    req?.resolve(ok);
    setOpen(false);
  };
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && answer(false)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('confirmTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{req?.message}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => answer(true)}>
            {t('continue')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
