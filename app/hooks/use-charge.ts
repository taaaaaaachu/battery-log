import { useEffect, useRef } from "react";
import { useFetcher } from "react-router";
import { toast } from "sonner";

/** 一覧の action(/?index)へ送る。どの画面から使っても同じところで記録する。 */
const LIST_ACTION = "/?index";

const form = (intent: string, key: string, ids: string[]) => new URLSearchParams([["intent", intent], ...ids.map((id) => [key, id])]);

/**
 * 充電を記録する(1本でもまとめてでも同じ)。記録できたらトーストを出し、そこから取り消せる。
 * onDone は記録できたあとに呼ぶ(まとめて操作の選択を解くなど)。
 */
export function useCharge(onDone?: () => void) {
  const fetcher = useFetcher<{ chargeIds: string[] }>();
  const undo = useFetcher();
  const message = useRef("");

  useEffect(() => {
    const ids = fetcher.data?.chargeIds;
    if (fetcher.state !== "idle" || !ids?.length) return;
    onDone?.();
    toast.success(message.current, {
      action: { label: "取り消す", onClick: () => undo.submit(form("undo", "chargeId", ids), { method: "post", action: LIST_ACTION }) },
    });
  }, [fetcher.data, fetcher.state]);

  return {
    charge(batteryIds: string[], doneMessage: string) {
      message.current = doneMessage;
      fetcher.submit(form("charge", "batteryId", batteryIds), { method: "post", action: LIST_ACTION });
    },
    busy: fetcher.state !== "idle",
  };
}
