import { Global, Module } from "@nestjs/common";
import { JobTrackerService } from "./job-tracker.service";

@Global()
@Module({ providers: [JobTrackerService], exports: [JobTrackerService] })
export class JobTrackingModule {}
