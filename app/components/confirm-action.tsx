import type { ReactElement, ReactNode } from "react";
import { Form } from "react-router";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "~/components/ui/alert-dialog";

/** 取り返しのつかない操作の前に確かめるダイアログ。確定すると intent をその画面の action へ送る。 */
export function ConfirmAction({
  trigger,
  title,
  description,
  intent,
  confirmLabel,
}: {
  /** ダイアログを開くボタン。 */
  trigger: ReactElement;
  title: ReactNode;
  description: ReactNode;
  intent: string;
  confirmLabel: string;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>やめる</AlertDialogCancel>
          <Form method="post">
            <input type="hidden" name="intent" value={intent} />
            <AlertDialogAction type="submit" className="w-full">
              {confirmLabel}
            </AlertDialogAction>
          </Form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
