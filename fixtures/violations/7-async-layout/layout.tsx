// expect: coffee/no-async-page
declare function counts(): Promise<number>;
declare const params: Promise<{ id: string }>;
const Layout = async (): Promise<number> => (await Promise.all([params, counts()]))[1];
export default Layout;
