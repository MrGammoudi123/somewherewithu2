import {defineConfig} from "vitest/config"
export default defineConfig({resolve:{alias:{"@":process.cwd()+"/src"}},test:{include:["tests/unit/**/*.test.ts","review/m017/*.test.ts"],maxWorkers:2}})
