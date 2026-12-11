"use client";

import * as React from "react";
import { useRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CrmActivityType } from "@prisma/client";
import { MessageSquarePlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { addActivityAction } from "../actions/opportunities";

export interface ActivityItem {
  id: string;
  type: CrmActivityType;
  subject: string | null;
  body: string | null;
  createdAt: Date | string;
  user?: { id: string; name: string; email: string } | null;
}

interface ActivityPanelProps {
  opportunityId: string;
  activities: ActivityItem[];
  canManage: boolean;
}

const LOGGABLE_TYPES: CrmActivityType[] = [
  CrmActivityType.NOTE,
  CrmActivityType.CALL,
  CrmActivityType.MEETING,
];

export function ActivityPanel({
  opportunityId,
  activities,
  canManage,
}: ActivityPanelProps) {
  const t = useTranslations("crm.activity");
  const tTypes = useTranslations("crm.activityTypes");
  const router = useRouter();

  const [type, setType] = React.useState<CrmActivityType>(
    CrmActivityType.NOTE
  );
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const submit = async () => {
    setIsSubmitting(true);
    try {
      const res = await addActivityAction({
        opportunityId,
        type,
        subject,
        body,
      });
      if (res.ok) {
        toast.success(t("saved"));
        setSubject("");
        setBody("");
        router.refresh();
      } else {
        toast.error(t.has(`errors.${res.error}`) ? t(`errors.${res.error}`) : res.error);
      }
    } catch {
      toast.error(t("errors.INTERNAL_ERROR"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {canManage && (
          <div className="space-y-2 rounded-lg border border-border/70 bg-muted/20 p-3">
            <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
              <div className="space-y-1.5">
                <Label className="text-xs">{t("type")}</Label>
                <Select
                  value={type}
                  onValueChange={(next) => setType(next as CrmActivityType)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LOGGABLE_TYPES.map((item) => (
                      <SelectItem key={item} value={item}>
                        {tTypes(item)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs" htmlFor="activity-subject">
                  {t("subject")}
                </Label>
                <Input
                  id="activity-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                />
              </div>
            </div>
            <Textarea
              rows={2}
              placeholder={t("placeholder")}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            <div className="flex justify-end">
              <Button
                size="sm"
                onClick={submit}
                disabled={isSubmitting || (!subject.trim() && !body.trim())}
                className="flex items-center gap-1.5"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                <span>{isSubmitting ? t("saving") : t("add")}</span>
              </Button>
            </div>
          </div>
        )}

        {activities.length === 0 ? (
          <EmptyState compact title={t("empty")} description={t("emptyHint")} />
        ) : (
          <ol className="relative space-y-3 border-s border-border/70 ps-4">
            {activities.map((activity) => (
              <li key={activity.id} className="relative">
                <span className="absolute -start-[1.32rem] top-1.5 h-2 w-2 rounded-full bg-primary/70" />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {tTypes(activity.type)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(activity.createdAt).toLocaleString("ar-EG")}
                  </span>
                  {activity.user && (
                    <span className="text-xs text-muted-foreground">
                      · {activity.user.name}
                    </span>
                  )}
                </div>
                {activity.subject && (
                  <p className="mt-1 text-sm font-medium">{activity.subject}</p>
                )}
                {activity.body && (
                  <p className="mt-0.5 whitespace-pre-line text-xs text-muted-foreground">
                    {activity.body}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
