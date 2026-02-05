import { sessions } from "./schema";

export interface SessionRow {
  sid: string;
  sessJson: any;
  expire: Date;
}

export default sessions;