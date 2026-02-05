import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useLocation } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertCircle } from "lucide-react";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();
  const [, setLocation] = useLocation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      await login(username, password);
      setLocation("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng nhập thất bại");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-end lg:justify-center lg:pr-32 p-4 relative overflow-hidden">
      {/* Background image with overlay */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/login-bg.png')" }}
      />
      {/* Gradient overlay - lighter on left to show MAPIP text */}
      <div className="absolute inset-0 bg-gradient-to-t from-navy-900/90 via-transparent to-teal-700/40 lg:bg-gradient-to-l lg:from-navy-900/70 lg:via-navy-800/50 lg:to-transparent" />

      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-1/2 -right-1/2 w-full h-full bg-teal-500/10 rounded-full blur-3xl animate-float" />
        <div className="absolute -bottom-1/2 -left-1/2 w-full h-full bg-navy-500/10 rounded-full blur-3xl animate-float" style={{ animationDelay: '1s' }} />
      </div>

      {/* Glass card */}
      <Card className="w-full max-w-md glass-teal shadow-2xl animate-scale-in relative z-10">
        {/* Top accent line */}
        <div className="absolute top-0 left-4 right-4 h-1 bg-gradient-to-r from-navy-600 via-teal-500 to-teal-400 rounded-b-full" />

        <CardHeader className="space-y-3 text-center pt-8 pb-4">
          <div className="flex justify-center mb-2 animate-fade-in">
            <div className="relative">
              <div className="absolute inset-0 bg-teal-500/20 rounded-full blur-xl" />
              <img src="/logo.png" alt="PosPip Logo" className="h-20 object-contain relative z-10 drop-shadow-lg" />
            </div>
          </div>
          <CardTitle className="text-2xl font-bold text-white">Phần mềm bán hàng PosPip</CardTitle>
          <CardDescription className="text-white/70">Đăng nhập để tiếp tục</CardDescription>
        </CardHeader>

        <CardContent className="pt-4">
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-md animate-slide-down">
                <AlertCircle className="h-4 w-4 text-red-600 flex-shrink-0" />
                <span className="text-sm text-red-600">{error}</span>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="username" className="text-sm font-medium text-white">
                Tên đăng nhập
              </Label>
              <Input
                id="username"
                type="text"
                placeholder="Nhập tên đăng nhập"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={isLoading}
                data-testid="input-username"
                className="h-11 input-focus-teal transition-all duration-200 bg-white/90 border-white/20"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-sm font-medium text-white">
                Mật khẩu
              </Label>
              <Input
                id="password"
                type="password"
                placeholder="Nhập mật khẩu"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isLoading}
                data-testid="input-password"
                className="h-11 input-focus-teal transition-all duration-200 bg-white/90 border-white/20"
              />
            </div>

            <Button
              type="submit"
              disabled={isLoading || !username || !password}
              className="w-full h-11 btn-teal-gradient text-base font-semibold shadow-lg hover:shadow-xl transition-all duration-200 button-press"
              data-testid="button-login"
            >
              {isLoading ? "Đang đăng nhập..." : "Đăng nhập"}
            </Button>
          </form>
        </CardContent>

        {/* Bottom decoration */}
        <div className="px-8 pb-6 pt-2">
          <div className="h-1 w-full bg-gradient-to-r from-transparent via-teal-300 to-transparent rounded-full opacity-30" />
        </div>
      </Card>
    </div>
  );
}
