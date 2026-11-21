import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { FileQuestionIcon, PlayIcon } from "lucide-react"

export default function PracticeNotFound() {
  return (
    <div className="container max-w-lg my-16">
      <Card className="text-center p-6 space-y-4">
        <div className="mx-auto size-14 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
          <FileQuestionIcon className="size-8" />
        </div>
        <CardHeader className="p-0">
          <CardTitle className="text-2xl font-bold">Session Not Found</CardTitle>
        </CardHeader>
        <CardContent className="p-0 text-sm text-muted-foreground">
          This practice session does not exist or you do not have permission to view it.
        </CardContent>
        <CardFooter className="p-0 pt-4 flex justify-center gap-3">
          <Button asChild variant="outline" className="cursor-pointer">
            <Link href="/app/practice">Practice Hub</Link>
          </Button>
          <Button asChild className="cursor-pointer">
            <Link href="/app/practice/new">
              <PlayIcon className="mr-2 size-4" />
              Start New Session
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
