import { type ComponentType, type JSX } from "react";
import { type ActionFunction, type LoaderFunction } from "react-router";

export type PageStringType = Record<
  string,
  () => Promise<{ default: ComponentType<unknown> }>
>;

export interface MyRouteObject {
  path: string;
  index?: boolean;
  type?: "single" | "wrap";
  loader?: LoaderFunction<unknown>;
  action?: ActionFunction<unknown>;
  Component?: () => JSX.Element;
  children?: MyRouteObject[];
}

export type PageConfigObject = Partial<Omit<MyRouteObject, "children">> & {
  loading?: (() => JSX.Element) | true;
};