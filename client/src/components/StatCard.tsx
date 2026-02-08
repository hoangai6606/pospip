import { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  title: string;
  value: string | number;
  icon: ReactNode;
  trend?: {
    value: number;
    isPositive: boolean;
  };
  color?: "indigo" | "green" | "purple" | "orange" | "yellow" | "gray";
}

const colorClasses = {
  indigo: "bg-indigo-50 text-indigo-600",
  green: "bg-green-50 text-green-600",
  purple: "bg-purple-50 text-purple-600",
  orange: "bg-orange-50 text-orange-600",
  yellow: "bg-yellow-50 text-yellow-600",
  gray: "bg-gray-50 text-gray-600",
};

export default function StatCard({
  title,
  value,
  icon,
  trend,
  color = "indigo",
}: StatCardProps) {
  return (
    <Card className="bg-white border-gray-200 hover:shadow-md transition-shadow stat-card">
      <CardContent className="pt-6">
        <div className="flex items-start justify-between">
          <div className="space-y-2">
            <p className="text-sm font-medium text-gray-500">{title}</p>
            <div className="flex items-baseline gap-2">
              <p className="text-2xl font-bold text-gray-900">{value}</p>
              {trend && (
                <span
                  className={cn(
                    "text-sm font-semibold",
                    trend.isPositive ? "text-green-600" : "text-red-600"
                  )}
                >
                  {trend.isPositive ? "+" : "-"}
                  {Math.abs(trend.value)}%
                </span>
              )}
            </div>
          </div>
          <div className={cn("p-3 rounded-lg", colorClasses[color])}>{icon}</div>
        </div>
      </CardContent>
    </Card>
  );
}
