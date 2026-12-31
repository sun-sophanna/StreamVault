import { useEffect, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { adminToast } from "../../components/admin/toast";
import { api } from "../../lib/apiClient";
import { filesApi } from "../files/api/filesApi";
import { importApi } from "../import/api/importApi";
import { forgetStartedJob, readStartedJobs, startedJobEvent } from "./api/startedJobs";

export function StartedJobToasts() {
  const { t } = useTranslation("admin");
  const [started, setStarted] = useState(readStartedJobs);
  useEffect(() => {
    const refresh = () => setStarted(readStartedJobs());
    window.addEventListener(startedJobEvent, refresh);
    return () => window.removeEventListener(startedJobEvent, refresh);
  }, []);
  const states = useQueries({ queries: started.map((job) => ({
    queryKey: ["started-job", job.kind, job.id],
    queryFn: async () => {
      if (job.kind === "import") return (await importApi.job(job.id)).status;
      if (job.kind === "upload") return (await filesApi.uploadSession(job.id)).status;
      return (await api.get<{ status: string }>(`/admin/jobs/${job.id}`)).data.status;
    },
    refetchInterval: (query: { state: { data?: string } }) => ["completed", "complete", "failed", "canceled"].includes(query.state.data ?? "") ? false : 3000,
  })) });
  useEffect(() => {
    started.forEach((job, index) => {
      const status = states[index]?.data;
      if (!status || !["completed", "complete", "failed", "canceled"].includes(status)) return;
      const label = job.kind === "import" ? t("import.job") : job.kind === "upload" ? t("jobsManage.upload") : t("jobsManage.type");
      if (status === "completed" || status === "complete") adminToast.success(t("jobsManage.finished", { type: label }));
      else adminToast.error(t("jobsManage.failed", { type: label }));
      forgetStartedJob(job.kind, job.id);
    });
  }, [started, states, t]);
  return null;
}
