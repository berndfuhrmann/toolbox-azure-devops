import { firstValueFrom, Observable } from "rxjs";
import { Exception, isException } from "../../../common/Exception";

export async function getApi<T>(api: Observable<T | Exception>): Promise<T> {
  const value = await firstValueFrom(api);
  if (isException(value)) {
    throw value.error;
  }
  return value;
}
