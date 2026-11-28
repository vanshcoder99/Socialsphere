import axios from "axios";
import { API_BASE_URL } from "./client";

// Admin requests use a separate bearer token and no social refresh interceptor.
export const adminApi = axios.create({ baseURL: API_BASE_URL, timeout: 15000 });
