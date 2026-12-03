"use client";

import { useRef, useState } from "react";
import {
  ArchiveIcon,
  CheckIcon,
  ChevronDownIcon,
  Loader2Icon,
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
  Undo2Icon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BundleDialog } from "@/components/bundles/BundleDialog";
import { STATUS_META, STATUS_ORDER } from "@/lib/status";
import { useArchiveBundle, useDeleteBundle, useSetStatus } from "@/hooks/useBundleDetail";
import type { BundleDetail, BundleFacets } from "@/types";

/**
 * The page's action row. Which buttons appear is decided by the `permissions` the
 * server attached to the bundle, but every handler still goes through an endpoint
 * that re-checks the same rules — hiding a button is politeness, not protection.
 */
export function BundleActions({
  bundle,
  facets,
  isAdmin,
}: {
  bundle: BundleDetail;
  facets: BundleFacets;
  isAdmin: boolean;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const moreActions = useRef<HTMLButtonElement>(null);
  const setStatus = useSetStatus();
  const archive = useArchiveBundle();
  const remove = useDeleteBundle();
  const pending = setStatus.isPending || archive.isPending || remove.isPending;
  const { canManage, canDelete } = bundle.permissions;
  const historyCount = bundle.activity.filter((entry) => entry.kind === "change").length;
  const commentCount = bundle.activity.length - historyCount;
  const canArchive = canManage && !bundle.isArchived;

  if (!canManage && !canDelete) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canManage && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="sm" variant="outline" disabled={pending}>
              {pending ? <Loader2Icon className="animate-spin" /> : null}
              Change status
              <ChevronDownIcon className="size-3.5 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuLabel>Move this bundle to</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {STATUS_ORDER.map((status) => (
              <DropdownMenuItem
                key={status}
                disabled={status === bundle.status}
                onSelect={() => setStatus.mutate({ id: bundle.id, status })}
              >
                <span aria-hidden>{STATUS_META[status].emoji}</span>
                {STATUS_META[status].label}
                {status === bundle.status && <CheckIcon className="ml-auto text-primary" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {canManage && (
        <Button type="button" size="sm" disabled={pending} onClick={() => setEditOpen(true)}>
          <PencilIcon />
          Edit
        </Button>
      )}

      {(canManage || canDelete) && (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button ref={moreActions} type="button" size="icon-sm" variant="ghost" disabled={pending} aria-label="More actions">
              <MoreHorizontalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48" onCloseAutoFocus={(event) => {
            if (confirmDelete) event.preventDefault();
          }}>
            {canManage && (
              <DropdownMenuItem
                disabled={pending}
                onSelect={() => archive.mutate({ id: bundle.id, archived: bundle.isArchived })}
              >
                {bundle.isArchived ? <Undo2Icon /> : <ArchiveIcon />}
                {bundle.isArchived ? "Unarchive" : "Archive"}
              </DropdownMenuItem>
            )}
            {canDelete && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  disabled={pending}
                  onSelect={() => setConfirmDelete(true)}
                >
                  <Trash2Icon />
                  Delete permanently
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <BundleDialog facets={facets} isAdmin={isAdmin} bundle={bundle} daily={bundle.daily} open={editOpen} onOpenChange={setEditOpen} />

      <Dialog open={confirmDelete} onOpenChange={(open) => {
        if (!pending) setConfirmDelete(open);
      }}>
        <DialogContent showCloseButton={!pending} onCloseAutoFocus={(event) => {
          event.preventDefault();
          requestAnimationFrame(() => moreActions.current?.focus());
        }}>
          <DialogHeader>
            <DialogTitle>Delete “{bundle.name}”?</DialogTitle>
            <DialogDescription>
              Permanent deletion removes {historyCount} history entries, {commentCount} comments and this bundle’s
              past financial metrics from reports. Archiving preserves its reporting history.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={() => {
                remove.mutate(bundle.id, { onSuccess: () => setConfirmDelete(false) });
              }}
            >
              {remove.isPending ? "Deleting…" : "Delete permanently"}
            </Button>
            {canArchive && (
              <Button
                type="button"
                disabled={pending}
                onClick={() => archive.mutate({ id: bundle.id, archived: false }, {
                  onSuccess: (result) => {
                    if (result.affected > 0) setConfirmDelete(false);
                  },
                })}
              >
                <ArchiveIcon />
                {archive.isPending ? "Archiving…" : "Archive bundle"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
